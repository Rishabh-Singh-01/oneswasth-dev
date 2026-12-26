import { type AppointmentStatus, type AttentionReason, newId } from "@oneswasth/shared";
import { sendSignal } from "../../db/live-signal";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { actorOf } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import * as repo from "./calendar.repo";

export type AppointmentRow = repo.AppointmentRow;
type Fields = repo.AppointmentFields;

/** Changes anything but the status, which only `applyAppointmentStatus` may. Bumps the version. */
export const changeAppointment = (
  tx: Tx,
  ctx: ClinicCtx,
  appointment: AppointmentRow,
  set: Omit<Fields, "status">,
) => repo.updateAppointment(tx, appointment, actorOf(ctx), set);

/**
 * The columns that go with a status. The arrival time is kept for as long as the patient has
 * arrived, so a corrected visit does not change it. Only a scheduled appointment can be flagged.
 */
export function fieldsFor(
  appointment: Pick<AppointmentRow, "status" | "arrivedAt">,
  to: AppointmentStatus,
  at: Date,
): Fields {
  const base = {
    status: to,
    arrivedAt: null,
    completedAt: null,
    cancelledAt: null,
    cancelledFrom: null,
    cancelReason: null,
    noShowAt: null,
    attentionReason: null,
    keptReason: null,
  };
  const arrivedAt = appointment.arrivedAt ?? at;
  switch (to) {
    case "scheduled":
      return base;
    case "arrived":
      return { ...base, arrivedAt };
    case "completed":
      return { ...base, arrivedAt, completedAt: at };
    case "cancelled":
      return {
        ...base,
        arrivedAt: appointment.arrivedAt,
        cancelledAt: at,
        cancelledFrom: appointment.status,
      };
    case "no_show":
      return { ...base, noShowAt: at };
    default:
      return to satisfies never;
  }
}

type EventInput = Omit<Parameters<typeof repo.insertEvent>[1], "id" | "clinicId" | "actorId">;

/** Appends to the appointment's history. */
export async function recordAppointmentEvent(
  tx: Tx,
  ctx: ClinicCtx,
  event: EventInput,
): Promise<void> {
  await repo.insertEvent(tx, {
    id: newId(),
    clinicId: ctx.clinicId,
    actorId: actorOf(ctx),
    ...event,
  });
}

type StatusChange = {
  appointment: AppointmentRow;
  to: AppointmentStatus;
  /** Columns besides those of the status itself: a reason, the flag of a restored one. */
  set?: { cancelReason?: string; attentionReason?: AttentionReason | null };
  isCorrection?: boolean;
  /** The visit whose arrival, end or correction caused it. */
  causeVisitId?: string;
  action: Parameters<typeof recordAudit>[2]["action"];
};

/**
 * The only way to change the status of an existing appointment: the row, its history, the audit
 * entry and the realtime signal together. Call with the row locked.
 */
export async function applyAppointmentStatus(
  tx: Tx,
  ctx: ClinicCtx,
  change: StatusChange,
): Promise<void> {
  const { appointment, to, set, causeVisitId } = change;
  await repo.updateAppointment(tx, appointment, actorOf(ctx), {
    ...fieldsFor(appointment, to, new Date()),
    ...set,
  });
  await recordAppointmentEvent(tx, ctx, {
    appointmentId: appointment.id,
    kind: "status",
    fromStatus: appointment.status,
    toStatus: to,
    isCorrection: change.isCorrection ?? false,
    causeVisitId: causeVisitId ?? null,
  });
  await recordAudit(tx, ctx, {
    action: change.action,
    entityType: "appointment",
    entityId: appointment.id,
    before: { status: appointment.status },
    after: { status: to, ...(causeVisitId ? { visitId: causeVisitId } : {}) },
  });
  await sendSignal(tx, "appointment", appointment.id, appointment.doctorId);
}

/** A visit's status change, as far as its appointment is concerned. */
export type VisitChange = {
  visitId: string;
  appointmentId: string | null;
  from: string;
  to: string;
};

async function followOne(tx: Tx, ctx: ClinicCtx, change: VisitChange, appointmentId: string) {
  const appointment = await repo.lockAppointmentRow(tx, ctx.clinicId, appointmentId);
  if (!appointment) {
    throw new Error("a visit's appointment is missing"); // the foreign key rules it out
  }
  if (change.from === "cancelled" && appointment.status !== "arrived") {
    throw new AppError("invalid_transition", {
      detail: `The visit's appointment is ${appointment.status}`,
    });
  }
  const causeVisitId = change.visitId;
  if (change.to === "completed" && appointment.status === "arrived") {
    const action = "appointment.completed";
    await applyAppointmentStatus(tx, ctx, { appointment, to: "completed", causeVisitId, action });
  } else if (change.from === "completed" && appointment.status === "completed") {
    await applyAppointmentStatus(tx, ctx, {
      appointment,
      to: "arrived",
      isCorrection: true,
      causeVisitId,
      action: "appointment.corrected",
    });
  }
}

/**
 * Keeps appointments in step with their visits: one completes with its visit and goes back to
 * Arrived when that is corrected. A cancelled visit leaves it Arrived for reception to decide; the
 * visit can only come back while it still is. Call after the visits are written.
 */
export async function followVisits(
  tx: Tx,
  ctx: ClinicCtx,
  changes: readonly VisitChange[],
): Promise<void> {
  const linked = changes
    .flatMap((change) =>
      change.appointmentId ? [{ change, appointmentId: change.appointmentId }] : [],
    )
    .sort((a, b) => a.appointmentId.localeCompare(b.appointmentId)); // the lock order
  for (const { change, appointmentId } of linked) {
    await followOne(tx, ctx, change, appointmentId);
  }
}
