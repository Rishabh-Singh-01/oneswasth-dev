import { type FollowUpStatus, newId } from "@oneswasth/shared";
import { sendSignal } from "../../db/live-signal";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { actorOf } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import * as repo from "./follow-up-links.repo";

export type FollowUpRow = repo.FollowUpRow;

/** Changes anything but the status, which only `applyFollowUpStatus` may. Bumps the version. */
export const changeFollowUp = (
  tx: Tx,
  ctx: ClinicCtx,
  followUp: FollowUpRow,
  set: Omit<repo.FollowUpFields, "status">,
) => repo.updateFollowUp(tx, followUp, actorOf(ctx), set);

type EventInput = Omit<
  Parameters<typeof repo.insertEvent>[1],
  "id" | "clinicId" | "actorId" | "at"
> & { id?: string };

/** Appends to the follow-up's history. False when an event with this id is already there. */
export async function recordFollowUpEvent(
  tx: Tx,
  ctx: ClinicCtx,
  { id = newId(), ...event }: EventInput,
): Promise<boolean> {
  const inserted = await repo.insertEvent(tx, {
    id,
    clinicId: ctx.clinicId,
    actorId: actorOf(ctx),
    ...event,
  });
  return inserted.length > 0;
}

/** The columns that go with a status. */
export function fieldsFor(
  to: FollowUpStatus,
  at: Date,
  by: { visitId?: string | undefined; reason?: string | undefined } = {},
): repo.FollowUpFields {
  const base = {
    status: to,
    completedAt: null,
    completedByVisit: false,
    cancelledAt: null,
    cancelReason: null,
  };
  switch (to) {
    case "active":
      return base;
    case "completed":
      return { ...base, completedAt: at, completedByVisit: by.visitId !== undefined };
    case "cancelled":
      return { ...base, cancelledAt: at, cancelReason: by.reason ?? null };
    default:
      return to satisfies never;
  }
}

const ACTIONS = {
  active: "follow_up.reopened",
  completed: "follow_up.completed",
  cancelled: "follow_up.cancelled",
} as const;

type StatusChange = {
  followUp: FollowUpRow;
  to: FollowUpStatus;
  /** The visit whose completion or correction caused it; without one, a person did it. */
  visitId?: string;
  /** Of a cancellation. Health data: kept on the row only. */
  reason?: string | undefined;
};

/**
 * The only way to change the status of an existing follow-up: the row, its history, the audit
 * entry and the realtime signal together. Call with the row locked.
 */
export async function applyFollowUpStatus(
  tx: Tx,
  ctx: ClinicCtx,
  { followUp, to, visitId, reason }: StatusChange,
): Promise<void> {
  await repo.updateFollowUp(
    tx,
    followUp,
    actorOf(ctx),
    fieldsFor(to, new Date(), { visitId, reason }),
  );
  await recordFollowUpEvent(tx, ctx, {
    followUpId: followUp.id,
    kind: "status",
    fromStatus: followUp.status,
    toStatus: to,
    isCorrection: to === "active",
    visitId: visitId ?? null,
  });
  await recordAudit(tx, ctx, {
    action: ACTIONS[to],
    entityType: "follow_up",
    entityId: followUp.id,
    before: { status: followUp.status },
    after: { status: to, ...(visitId ? { visitId } : {}) },
  });
  await sendSignal(tx, "follow_up", followUp.id, followUp.assignedDoctorId);
}
