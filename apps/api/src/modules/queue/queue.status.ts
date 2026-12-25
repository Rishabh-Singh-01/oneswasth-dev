import { newId, type VisitStatus } from "@oneswasth/shared";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { actorOf } from "../../lib/service-utils";
import { insertStatusEvents } from "./queue.events.repo";
import type * as repo from "./queue.repo";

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
