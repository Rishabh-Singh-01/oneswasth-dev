import type {
  Appointment,
  CreateAppointmentRequest,
  DoctorSlotsResponse,
  UpdateAppointmentRequest,
} from "@oneswasth/shared";
import { sendSignal } from "../../db/live-signal";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { mapDbError } from "../../lib/db-errors";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { actorOf, assertVersion, idInUse } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import {
  type AppointmentRow,
  changeAppointment,
  listFreeSlots,
  lockAppointment,
  lockForBooking,
  recordAppointmentEvent,
  takeSlot,
} from "../calendar";
import { clinicDateOf } from "../clinic";
import { linkFollowUpToAppointment } from "../follow-up-links";
import { assertPatientExists } from "../queue";
import * as repo from "./appointments.repo";
import { loadAppointment } from "./appointments.view";

/** A clinic transaction in which two people may want the same time (the index has the last word). */
export async function withBookingTx<T>(ctx: ClinicCtx, fn: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await withClinicTx(ctx, fn);
  } catch (err) {
    throw mapDbError(err, {
      appointments_doctor_id_starts_at_key: () => new AppError("slot_unavailable"),
    });
  }
}

export function getSlots(
  ctx: ClinicCtx,
  doctorId: string,
  date: string,
): Promise<DoctorSlotsResponse> {
  return withClinicTx(ctx, async (tx) =>
    listFreeSlots(tx, ctx.clinicId, {
      doctorId,
      date,
      today: await clinicDateOf(tx, ctx.clinicId),
    }),
  );
}

async function insertBooking(
  tx: Tx,
  ctx: ClinicCtx,
  body: CreateAppointmentRequest,
  today: string,
): Promise<void> {
  const { clinicId } = ctx;
  const { id, patientId, doctorId } = body;
  await assertPatientExists(tx, clinicId, patientId);
  const startsAt = new Date(body.startsAt);
  const slot = await takeSlot(tx, clinicId, { doctorId, startsAt, today });
  const inserted = await repo.insertAppointment(tx, {
    id,
    clinicId,
    patientId,
    doctorId,
    startsAt,
    ...slot,
    reason: body.reason ?? null,
    createdBy: actorOf(ctx),
  });
  if (!inserted) {
    throw idInUse();
  }
  await recordAppointmentEvent(tx, ctx, {
    appointmentId: id,
    kind: "status",
    toStatus: "scheduled",
    toDoctorId: doctorId,
    toStartsAt: startsAt,
  });
  await recordAudit(tx, ctx, {
    action: "appointment.booked",
    entityType: "appointment",
    entityId: id,
    after: { patientId, doctorId, startsAt: startsAt.toISOString() },
  });
  if (body.followUp) {
    await linkFollowUpToAppointment(tx, ctx, {
      appointment: { id, patientId },
      ref: body.followUp,
    });
  }
  await sendSignal(tx, "appointment", id, doctorId);
}

/** Books one of the doctor's free slots. `created` is false for a retry of the same id. */
export function bookAppointment(
  ctx: ClinicCtx,
  body: CreateAppointmentRequest,
): Promise<{ appointment: Appointment; created: boolean }> {
  return withBookingTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    await lockForBooking(tx, clinicId, body.doctorId);
    const today = await clinicDateOf(tx, clinicId);
    const existing = await repo.selectAppointment(tx, clinicId, body.id);
    if (existing && existing.patientId !== body.patientId) {
      throw idInUse();
    }
    if (!existing) {
      await insertBooking(tx, ctx, body, today);
    }
    return {
      appointment: await loadAppointment(tx, clinicId, body.id, today),
      created: !existing,
    };
  });
}

type Move = { doctorId: string; startsAt: Date };

/** Gives the appointment its new time. A flag, or the decision to keep it, was about the old one. */
async function reschedule(tx: Tx, ctx: ClinicCtx, before: AppointmentRow, move: Move) {
  const { doctorId, startsAt } = move;
  const today = await clinicDateOf(tx, ctx.clinicId);
  const slot = await takeSlot(tx, ctx.clinicId, { doctorId, startsAt, today, exceptId: before.id });
  await recordAppointmentEvent(tx, ctx, {
    appointmentId: before.id,
    kind: "rescheduled",
    fromDoctorId: before.doctorId,
    toDoctorId: doctorId,
    fromStartsAt: before.startsAt,
    toStartsAt: startsAt,
  });
  await recordAudit(tx, ctx, {
    action: "appointment.rescheduled",
    entityType: "appointment",
    entityId: before.id,
    before: { doctorId: before.doctorId, startsAt: before.startsAt.toISOString() },
    after: { doctorId, startsAt: startsAt.toISOString() },
  });
  return { doctorId, startsAt, ...slot, attentionReason: null, keptReason: null };
}

/** The columns an edit changes, with their history written; `undefined` when nothing differs. */
async function applyEdit(
  tx: Tx,
  ctx: ClinicCtx,
  before: AppointmentRow,
  body: UpdateAppointmentRequest,
) {
  const { doctorId = before.doctorId, reason = before.reason } = body;
  const startsAt = body.startsAt ? new Date(body.startsAt) : before.startsAt;
  const isMoved = doctorId !== before.doctorId || startsAt.getTime() !== before.startsAt.getTime();
  const hasNewReason = reason !== before.reason;
  const moved = isMoved ? await reschedule(tx, ctx, before, { doctorId, startsAt }) : {};
  if (hasNewReason) {
    await recordAudit(tx, ctx, {
      action: "appointment.updated",
      entityType: "appointment",
      entityId: before.id,
      after: { reasonChanged: true }, // the text is health data
    });
  }
  return isMoved || hasNewReason ? { ...moved, reason } : undefined;
}

/** Moves a scheduled appointment to another free slot, also of another doctor; edits the reason. */
export function editAppointment(
  ctx: ClinicCtx,
  id: string,
  body: UpdateAppointmentRequest,
): Promise<Appointment> {
  return withBookingTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const seen = foundOr404(await repo.selectAppointment(tx, clinicId, id));
    const doctorId = body.doctorId ?? seen.doctorId;
    await lockForBooking(tx, clinicId, doctorId);
    const before = await lockAppointment(tx, clinicId, id);
    assertVersion(before.version, body.expectedVersion);
    assertVersion(before.version, seen.version); // the doctor locked is the one it has
    if (before.status !== "scheduled") {
      throw new AppError("invalid_transition", { detail: `The appointment is ${before.status}` });
    }
    const changes = await applyEdit(tx, ctx, before, body);
    if (changes) {
      await changeAppointment(tx, ctx, before, changes);
      await sendSignal(tx, "appointment", id, doctorId);
    }
    return loadAppointment(tx, clinicId, id, await clinicDateOf(tx, clinicId));
  });
}
