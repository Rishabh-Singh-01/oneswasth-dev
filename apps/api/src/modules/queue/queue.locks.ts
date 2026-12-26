import { newId } from "@oneswasth/shared";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { mapDbError } from "../../lib/db-errors";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { lockClinicForQueue } from "../calendar";
import { selectClosure } from "./queue.day.repo";
import * as rows from "./queue.locks.repo";
import * as repo from "./queue.repo";

/**
 * Lock order of the module (BE-TX-3), a part of the calendar module's: the clinic row, the doctor's
 * profile (only when their availability changes), the clinic's visit counter, queue days in id
 * order, visits, the doctor's membership, appointments, follow-ups. Every command follows it, so two
 * of them cannot deadlock.
 */

/** The first visit of a clinic is VIS-1001. */
const NUMBER_BEFORE_FIRST = 1000;

/** What the database refuses if two commands still meet (the indexes are the last word). */
const CONFLICTS = {
  visits_one_active_per_patient: () => new AppError("duplicate_active_visit"),
  visits_one_live_per_appointment: () => new AppError("duplicate_active_visit"),
  visits_one_consulting_per_queue_day: () => new AppError("stale_version"),
  visits_waiting_position_excl: () => new AppError("stale_version"),
};

/** A queue command: a clinic transaction whose constraint conflicts come back as problems. */
export async function withQueueTx<T>(ctx: ClinicCtx, fn: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await withClinicTx(ctx, async (tx) => {
      await lockClinicForQueue(tx, ctx.clinicId);
      return fn(tx);
    });
  } catch (err) {
    throw mapDbError(err, CONFLICTS);
  }
}

/**
 * Row-locks the clinic's visit counter (created on first use) and returns the last number given
 * out. Taken first by everything that adds or reopens a visit and by closing the day.
 */
export async function lockCounter(tx: Tx, clinicId: string): Promise<number> {
  await rows.insertCounter(tx, { clinicId, lastNumber: NUMBER_BEFORE_FIRST });
  const row = await rows.lockCounterRow(tx, clinicId);
  return row?.lastNumber ?? NUMBER_BEFORE_FIRST;
}

export const setCounter = rows.updateCounter;

/** The id of a doctor's queue day, created on first use. Call before taking any queue-day lock. */
export async function ensureQueueDay(
  tx: Tx,
  clinicId: string,
  doctorId: string,
  clinicDate: string,
): Promise<string> {
  await rows.insertQueueDay(tx, { id: newId(), clinicId, doctorId, clinicDate });
  const row = await rows.selectQueueDayId(tx, clinicId, doctorId, clinicDate);
  return foundOr404(row).id;
}

/** Row-locks queue days in id order; empty ids are skipped. */
export async function lockQueueDays(
  tx: Tx,
  clinicId: string,
  ids: readonly (string | null)[],
): Promise<void> {
  const present = ids.filter((id) => id !== null);
  if (present.length > 0) {
    await rows.lockQueueDayRows(tx, clinicId, present);
  }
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
  const { status, userId } = foundOr404(await rows.lockDoctorMembership(tx, clinicId, doctorId));
  const user = await rows.selectUserStatus(tx, userId);
  if (status !== "active" || user?.status !== "active") {
    throw new AppError("doctor_unavailable", { detail: "The doctor no longer works here" });
  }
}

/** Patients can be added only while the day is open. Call with the counter locked. */
export async function assertDayOpen(tx: Tx, clinicId: string, today: string): Promise<void> {
  if (await selectClosure(tx, clinicId, today)) {
    throw new AppError("clinic_day_closed");
  }
}
