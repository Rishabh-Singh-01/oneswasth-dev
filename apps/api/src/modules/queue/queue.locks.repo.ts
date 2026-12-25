import { and, asc, eq, inArray } from "drizzle-orm";
import { clinicMemberships, doctorQueueDays, users, visitCounters } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";

/** The queries behind `queue.locks.ts`, which holds the lock order. Call them only from there. */

export const insertCounter = (tx: Tx, row: typeof visitCounters.$inferInsert) =>
  tx.insert(visitCounters).values(row).onConflictDoNothing({ target: visitCounters.clinicId });

export const lockCounterRow = (tx: Tx, clinicId: string) =>
  tx
    .select({ lastNumber: visitCounters.lastNumber })
    .from(visitCounters)
    .where(eq(visitCounters.clinicId, clinicId))
    .for("update")
    .then(firstRow);

export const updateCounter = (tx: Tx, clinicId: string, lastNumber: number) =>
  tx
    .update(visitCounters)
    .set({ lastNumber, updatedAt: new Date() })
    .where(eq(visitCounters.clinicId, clinicId));

export const insertQueueDay = (tx: Tx, row: typeof doctorQueueDays.$inferInsert) =>
  tx
    .insert(doctorQueueDays)
    .values(row)
    .onConflictDoNothing({ target: [doctorQueueDays.doctorId, doctorQueueDays.clinicDate] });

export const selectQueueDayId = (tx: Tx, clinicId: string, doctorId: string, clinicDate: string) =>
  tx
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

/** In id order, whatever the order of `ids`. */
export const lockQueueDayRows = (tx: Tx, clinicId: string, ids: string[]) =>
  tx
    .select({ id: doctorQueueDays.id })
    .from(doctorQueueDays)
    .where(and(eq(doctorQueueDays.clinicId, clinicId), inArray(doctorQueueDays.id, ids)))
    .orderBy(asc(doctorQueueDays.id))
    .for("update");

/** A doctor's membership with a shared lock: nobody can deactivate it meanwhile. */
export const lockDoctorMembership = (tx: Tx, clinicId: string, doctorId: string) =>
  tx
    .select({ status: clinicMemberships.status, userId: clinicMemberships.userId })
    .from(clinicMemberships)
    .where(
      and(
        eq(clinicMemberships.clinicId, clinicId),
        eq(clinicMemberships.id, doctorId),
        eq(clinicMemberships.role, "doctor"),
      ),
    )
    .for("share")
    .then(firstRow);

export const selectUserStatus = (tx: Tx, userId: string) =>
  tx.select({ status: users.status }).from(users).where(eq(users.id, userId)).then(firstRow);
