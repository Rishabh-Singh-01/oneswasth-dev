import { newId } from "@oneswasth/shared";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  clinicDayClosures,
  clinicMemberships,
  doctorQueueDays,
  users,
  visitCounters,
} from "../../db/schema";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { mapDbError } from "../../lib/db-errors";
import { AppError } from "../../lib/errors";
import { firstRow, foundOr404 } from "../../lib/rows";
import * as repo from "./queue.repo";

/**
 * Lock order of the module (BE-TX-3): the clinic's visit counter, then queue days in id order, then
 * visits, then the doctor's membership. Every command follows it, so two of them cannot deadlock.
 */

/** The first visit of a clinic is VIS-1001. */
const NUMBER_BEFORE_FIRST = 1000;

/** What the database refuses if two commands still meet (the indexes are the last word). */
const CONFLICTS = {
  visits_one_active_per_patient: () => new AppError("duplicate_active_visit"),
  visits_one_consulting_per_queue_day: () => new AppError("stale_version"),
  visits_waiting_position_excl: () => new AppError("stale_version"),
};

/** A queue command: a clinic transaction whose constraint conflicts come back as problems. */
export async function withQueueTx<T>(ctx: ClinicCtx, fn: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await withClinicTx(ctx, fn);
  } catch (err) {
    throw mapDbError(err, CONFLICTS);
  }
}

/**
 * Row-locks the clinic's visit counter (created on first use) and returns the last number given
 * out. Taken first by everything that adds or reopens a visit and by closing the day.
 */
export async function lockCounter(tx: Tx, clinicId: string): Promise<number> {
  await tx
    .insert(visitCounters)
    .values({ clinicId, lastNumber: NUMBER_BEFORE_FIRST })
    .onConflictDoNothing({ target: visitCounters.clinicId });
  const row = await tx
    .select({ lastNumber: visitCounters.lastNumber })
    .from(visitCounters)
    .where(eq(visitCounters.clinicId, clinicId))
    .for("update")
    .then(firstRow);
  return row?.lastNumber ?? NUMBER_BEFORE_FIRST;
}

export const setCounter = (tx: Tx, clinicId: string, lastNumber: number) =>
  tx
    .update(visitCounters)
    .set({ lastNumber, updatedAt: new Date() })
    .where(eq(visitCounters.clinicId, clinicId));

/** The id of a doctor's queue day, created on first use. Call before taking any queue-day lock. */
export async function ensureQueueDay(
  tx: Tx,
  clinicId: string,
  doctorId: string,
  clinicDate: string,
): Promise<string> {
  await tx
    .insert(doctorQueueDays)
    .values({ id: newId(), clinicId, doctorId, clinicDate })
    .onConflictDoNothing({ target: [doctorQueueDays.doctorId, doctorQueueDays.clinicDate] });
  const row = await tx
    .select({ id: doctorQueueDays.id })
    .from(doctorQueueDays)
    .where(
      and(
        eq(doctorQueueDays.clinicId, clinicId),
        eq(doctorQueueDays.doctorId, doctorId),
        eq(doctorQueueDays.clinicDate, clinicDate),
      ),
    )
    .then(firstRow);
  return foundOr404(row).id;
}

/** Row-locks queue days in id order; empty ids are skipped. */
export async function lockQueueDays(
  tx: Tx,
  clinicId: string,
  ids: readonly (string | null)[],
): Promise<void> {
  const present = ids.filter((id) => id !== null);
  if (present.length === 0) {
    return;
  }
  await tx
    .select({ id: doctorQueueDays.id })
    .from(doctorQueueDays)
    .where(and(eq(doctorQueueDays.clinicId, clinicId), inArray(doctorQueueDays.id, present)))
    .orderBy(asc(doctorQueueDays.id))
    .for("update");
}

/**
 * Locks a visit after its queue day (and `alsoLock`, e.g. the queue it moves to). The visit is read
 * first to find its queue; if it changed queues before the lock was ours, the caller's view is stale.
 */
export async function lockVisit(
  tx: Tx,
  clinicId: string,
  visitId: string,
  alsoLock?: string,
): Promise<repo.VisitRow> {
  const seen = foundOr404(await repo.selectVisit(tx, clinicId, visitId));
  await lockQueueDays(tx, clinicId, [seen.queueDayId, alsoLock ?? null]);
  const visit = foundOr404(await repo.lockVisitRow(tx, clinicId, visitId));
  if (visit.queueDayId !== seen.queueDayId) {
    throw new AppError("stale_version");
  }
  return visit;
}

/** A doctor of this clinic who still works here. Shared lock: they cannot be deactivated meanwhile. */
export async function lockActiveDoctor(tx: Tx, clinicId: string, doctorId: string): Promise<void> {
  const isDoctor = and(
    eq(clinicMemberships.clinicId, clinicId),
    eq(clinicMemberships.id, doctorId),
    eq(clinicMemberships.role, "doctor"),
  );
  const membership = await tx
    .select({ status: clinicMemberships.status, userId: clinicMemberships.userId })
    .from(clinicMemberships)
    .where(isDoctor)
    .for("share")
    .then(firstRow);
  const { status, userId } = foundOr404(membership);
  const user = await tx
    .select({ status: users.status })
    .from(users)
    .where(eq(users.id, userId))
    .then(firstRow);
  if (status !== "active" || user?.status !== "active") {
    throw new AppError("doctor_unavailable", { detail: "The doctor no longer works here" });
  }
}

export const selectClosure = (tx: Tx, clinicId: string, clinicDate: string) =>
  tx
    .select({
      id: clinicDayClosures.id,
      clinicDate: clinicDayClosures.clinicDate,
      closedAt: clinicDayClosures.closedAt,
      closedBy: users.fullName,
    })
    .from(clinicDayClosures)
    .innerJoin(users, eq(users.id, clinicDayClosures.closedBy))
    .where(
      and(
        eq(clinicDayClosures.clinicId, clinicId),
        eq(clinicDayClosures.clinicDate, clinicDate),
        sql`${clinicDayClosures.reopenedAt} is null`,
      ),
    )
    .then(firstRow);

/** Patients can be added only while the day is open. Call with the counter locked. */
export async function assertDayOpen(tx: Tx, clinicId: string, today: string): Promise<void> {
  if (await selectClosure(tx, clinicId, today)) {
    throw new AppError("clinic_day_closed");
  }
}
