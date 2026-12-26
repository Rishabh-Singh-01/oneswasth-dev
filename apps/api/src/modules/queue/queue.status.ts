import { newId, type VisitStatus } from "@oneswasth/shared";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { actorOf } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { followVisits } from "../calendar";
import { followUpsFollowVisits } from "../follow-up-links";
import { insertStatusEvents } from "./queue.events.repo";
import * as repo from "./queue.repo";

type Fields = Parameters<typeof repo.updateVisit>[3];

const NOT_CANCELLED = { cancelledAt: null, cancelledFrom: null, cancelReason: null };

/**
 * The columns that go with a status. Times of the way so far are kept, so a corrected visit shows
 * how long the patient has really waited, and a cancelled one can be brought back as it was.
 * `position` is the caller's: only they know the place in the queue.
 */
export function fieldsFor(visit: repo.VisitRow, to: VisitStatus, at: Date): Fields {
  const base = { status: to, position: null, replacedVisitId: null };
  switch (to) {
    case "registered":
      return { ...base, ...NOT_CANCELLED };
    case "waiting":
      return {
        ...base,
        ...NOT_CANCELLED,
        waitingAt: visit.waitingAt ?? at,
        consultingAt: null,
        completedAt: null,
      };
    case "consulting":
      return {
        ...base,
        ...NOT_CANCELLED,
        consultingAt: visit.consultingAt ?? at,
        completedAt: null,
      };
    case "completed":
      return { ...base, ...NOT_CANCELLED, completedAt: visit.completedAt ?? at };
    case "cancelled":
      return { ...base, cancelledAt: at, cancelledFrom: visit.status };
    default:
      return to satisfies never;
  }
}

type EventInput = {
  visit: repo.VisitRow;
  from?: VisitStatus | null;
  to: VisitStatus;
  id?: string;
  isAuto?: boolean;
  causeEventId?: string;
  /** Set for a correction: the event it undoes. */
  corrects?: string;
};

/** Appends to the status history, in the given order (ids are time-sorted). */
export async function recordStatusEvents(
  tx: Tx,
  ctx: ClinicCtx,
  inputs: readonly EventInput[],
): Promise<void> {
  await insertStatusEvents(
    tx,
    inputs.map((e) => ({
      id: e.id ?? newId(),
      clinicId: ctx.clinicId,
      visitId: e.visit.id,
      fromStatus: e.from === undefined ? e.visit.status : e.from,
      toStatus: e.to,
      isCorrection: e.corrects !== undefined,
      correctsEventId: e.corrects ?? null,
      isAuto: e.isAuto ?? false,
      causeEventId: e.causeEventId ?? null,
      actorId: actorOf(ctx),
    })),
  );
}

type StatusChange = {
  visit: repo.VisitRow;
  to: VisitStatus;
  /** Columns besides those of the status itself: the place in a queue, the reason. */
  set?: Fields;
  event?: Pick<EventInput, "id" | "isAuto" | "causeEventId" | "corrects">;
  action: Parameters<typeof recordAudit>[2]["action"];
  /** For the audit row, besides the status. Never a reason or other health data. */
  after?: Record<string, string | null>;
};

/**
 * The only way to change the status of an existing visit: the row, its history, the audit entry and
 * what follows for its appointment and follow-ups together. Changes that belong together go in one
 * call, in the order the rows must change (the database allows one consultation per queue).
 */
export async function applyStatus(
  tx: Tx,
  ctx: ClinicCtx,
  ...changes: readonly StatusChange[]
): Promise<void> {
  const at = new Date();
  for (const { visit, to, set } of changes) {
    await repo.updateVisit(tx, visit, actorOf(ctx), { ...fieldsFor(visit, to, at), ...set });
  }
  await recordStatusEvents(
    tx,
    ctx,
    changes.map(({ visit, to, event }) => ({ visit, to, ...event })),
  );
  for (const { visit, to, action, after } of changes) {
    await recordAudit(tx, ctx, {
      action,
      entityType: "visit",
      entityId: visit.id,
      before: { status: visit.status },
      after: { status: to, ...after },
    });
  }
  await followVisits(
    tx,
    ctx,
    changes.map(({ visit, to }) => ({
      visitId: visit.id,
      appointmentId: visit.appointmentId,
      from: visit.status,
      to,
    })),
  );
  await followUpsFollowVisits(
    tx,
    ctx,
    changes.map(({ visit, to }) => ({ visitId: visit.id, from: visit.status, to })),
  );
}
