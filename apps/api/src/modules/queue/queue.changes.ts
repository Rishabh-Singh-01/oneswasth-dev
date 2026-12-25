import { newId, type VisitStatus } from "@oneswasth/shared";
import { sql } from "drizzle-orm";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { actorOf } from "../../lib/service-utils";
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
  await repo.insertStatusEvents(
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

/** The end of a queue: after everyone waiting. */
export async function lastPosition(tx: Tx, clinicId: string, queueDayId: string): Promise<number> {
  const waiting = await repo.selectWaitingOrder(tx, clinicId, queueDayId);
  return (waiting.at(-1)?.position ?? 0) + 1;
}

/** Before everyone waiting. */
export async function firstPosition(tx: Tx, clinicId: string, queueDayId: string): Promise<number> {
  const waiting = await repo.selectWaitingOrder(tx, clinicId, queueDayId);
  return (waiting[0]?.position ?? 2) - 1;
}

/** An earlier day's visit can only end; it takes no part in today's queues. */
export function assertToday(visit: repo.VisitRow, today: string): void {
  if (visit.clinicDate !== today) {
    throw new AppError("invalid_transition", { detail: "The visit is from an earlier day" });
  }
}

/** A doctor works on their own visits only; reception on all. Another clinic's visit was a 404. */
export async function assertOwnVisit(tx: Tx, ctx: ClinicCtx, doctorId: string | null) {
  if (ctx.roles.includes("receptionist")) {
    return;
  }
  const own = await repo.selectOwnDoctorId(tx, ctx.clinicId, actorOf(ctx));
  if (!own || own.id !== doctorId) {
    throw new AppError("forbidden", { detail: "Another doctor's queue" });
  }
}

/** The parts of the queue a browser refetches when told. */
type SignalEntity = "visit" | "availability" | "clinic_day";

/**
 * Tells the clinic's open screens to refetch: ids only, sent when the transaction commits
 * (PERF-RT-1).
 */
export async function sendSignal(
  tx: Tx,
  entity: SignalEntity,
  id: string,
  doctorId: string | null = null,
): Promise<void> {
  await tx.execute(sql`select live.signal(${entity}, ${id}::uuid, ${doctorId}::uuid)`);
}
