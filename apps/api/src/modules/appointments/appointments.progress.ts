import {
  type Appointment,
  type CancelAppointmentRequest,
  type CorrectAppointmentRequest,
  canCancelAppointment,
  canRestoreAppointment,
  canTransitionAppointment,
  type KeepAppointmentRequest,
  type MarkNoShowRequest,
} from "@oneswasth/shared";
import { sendSignal } from "../../db/live-signal";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { assertVersion } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import {
  type AppointmentRow,
  applyAppointmentStatus,
  changeAppointment,
  hasStarted,
  lockAppointment,
  lockClinicForQueue,
  lockForBooking,
  reclaimSlot,
  recordAppointmentEvent,
} from "../calendar";
import { clinicDateOf } from "../clinic";
import { cancelArrival, lockVisit } from "../queue";
import { withBookingTx } from "./appointments.booking";
import * as repo from "./appointments.repo";
import { loadAppointment } from "./appointments.view";

const refuse = (appointment: AppointmentRow, detail?: string) =>
  new AppError("invalid_transition", {
    detail: detail ?? `The appointment is ${appointment.status}`,
  });

/** Locks an appointment after its visit, if it has one: the lock order of the calendar module. */
async function lockWithVisit(tx: Tx, clinicId: string, id: string, expectedVersion: number) {
  const [linked] = await repo.selectVisitsOf(tx, clinicId, [id]);
  const visit = linked ? await lockVisit(tx, clinicId, linked.id) : undefined;
  const appointment = await lockAppointment(tx, clinicId, id);
  assertVersion(appointment.version, expectedVersion);
  return { appointment, visit };
}

/** Cancels an expected patient, or one who arrived but is in no queue (with their visit). */
export function cancelAppointment(
  ctx: ClinicCtx,
  id: string,
  body: CancelAppointmentRequest,
): Promise<Appointment> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    await lockClinicForQueue(tx, clinicId);
    const today = await clinicDateOf(tx, clinicId);
    const { appointment, visit } = await lockWithVisit(tx, clinicId, id, body.expectedVersion);
    if (!canCancelAppointment({ status: appointment.status, visitStatus: visit?.status })) {
      throw refuse(appointment);
    }
    if (visit?.status === "registered") {
      await cancelArrival(tx, ctx, visit);
    }
    await applyAppointmentStatus(tx, ctx, {
      appointment,
      to: "cancelled",
      ...(body.reason ? { set: { cancelReason: body.reason } } : {}),
      action: "appointment.cancelled",
    });
    return loadAppointment(tx, clinicId, id, today);
  });
}

/** From the appointment's time on: before it nobody can know. */
export function markNoShow(
  ctx: ClinicCtx,
  id: string,
  body: MarkNoShowRequest,
): Promise<Appointment> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const today = await clinicDateOf(tx, clinicId);
    const appointment = await lockAppointment(tx, clinicId, id);
    assertVersion(appointment.version, body.expectedVersion);
    if (!canTransitionAppointment(appointment.status, "no_show")) {
      throw refuse(appointment);
    }
    if (!(await hasStarted(tx, clinicId, appointment.startsAt))) {
      throw refuse(appointment, "The appointment's time has not come");
    }
    await applyAppointmentStatus(tx, ctx, {
      appointment,
      to: "no_show",
      action: "appointment.no_show",
    });
    return loadAppointment(tx, clinicId, id, today);
  });
}

/** Leaves a flagged appointment as it is. The same reason does not flag it again. */
export function keepAppointment(
  ctx: ClinicCtx,
  id: string,
  body: KeepAppointmentRequest,
): Promise<Appointment> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const today = await clinicDateOf(tx, clinicId);
    const appointment = await lockAppointment(tx, clinicId, id);
    assertVersion(appointment.version, body.expectedVersion);
    const { attentionReason } = appointment;
    if (!attentionReason) {
      throw refuse(appointment, "The appointment is not flagged");
    }
    await changeAppointment(tx, ctx, appointment, {
      attentionReason: null,
      keptReason: attentionReason,
    });
    await recordAppointmentEvent(tx, ctx, { appointmentId: id, kind: "kept" });
    await recordAudit(tx, ctx, {
      action: "appointment.kept",
      entityType: "appointment",
      entityId: id,
      after: { attentionReason },
    });
    await sendSignal(tx, "appointment", id, appointment.doctorId);
    return loadAppointment(tx, clinicId, id, today);
  });
}

/**
 * Back to Scheduled after an arrival, a cancellation or a no-show by mistake. An arrival takes its
 * visit with it; the others need their time to be free still.
 */
export function restoreAppointment(
  ctx: ClinicCtx,
  id: string,
  body: CorrectAppointmentRequest,
): Promise<Appointment> {
  return withBookingTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const seen = foundOr404(await repo.selectAppointment(tx, clinicId, id));
    await lockForBooking(tx, clinicId, seen.doctorId);
    const today = await clinicDateOf(tx, clinicId);
    const { appointment, visit } = await lockWithVisit(tx, clinicId, id, body.expectedVersion);
    assertVersion(appointment.version, seen.version); // the doctor locked is the one it has
    if (!canRestoreAppointment({ ...appointment, visitStatus: visit?.status, today })) {
      throw refuse(appointment);
    }
    const attentionReason = await reclaimSlot(tx, clinicId, appointment, today);
    if (visit?.status === "registered") {
      await cancelArrival(tx, ctx, visit);
    }
    await applyAppointmentStatus(tx, ctx, {
      appointment,
      to: body.to,
      set: { attentionReason },
      isCorrection: true,
      action: "appointment.corrected",
    });
    return loadAppointment(tx, clinicId, id, today);
  });
}
