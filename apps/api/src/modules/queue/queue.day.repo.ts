import { OPEN_VISIT_STATUSES } from "@oneswasth/shared";
import { and, eq, inArray, sql } from "drizzle-orm";
import { clinicDayClosures, users, visits } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";

/** The closure in force on a day: one that was not reopened. */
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

/** `undefined` when the id is already taken. */
export const insertClosure = (tx: Tx, row: typeof clinicDayClosures.$inferInsert) =>
  tx
    .insert(clinicDayClosures)
    .values(row)
    .onConflictDoNothing({ target: clinicDayClosures.id })
    .returning({ id: clinicDayClosures.id })
    .then(firstRow);

export const updateReopened = (
  tx: Tx,
  clinicId: string,
  closureId: string,
  set: { reopenedAt: Date; reopenedBy: string },
) =>
  tx
    .update(clinicDayClosures)
    .set(set)
    .where(and(eq(clinicDayClosures.clinicId, clinicId), eq(clinicDayClosures.id, closureId)));

/** What is still open on a day: id and status only. */
export const selectOpenOfDay = (tx: Tx, clinicId: string, date: string) =>
  tx
    .select({ id: visits.id, status: visits.status })
    .from(visits)
    .where(
      and(
        eq(visits.clinicId, clinicId),
        eq(visits.clinicDate, date),
        inArray(visits.status, OPEN_VISIT_STATUSES),
      ),
    );
