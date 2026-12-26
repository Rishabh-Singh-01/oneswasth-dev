import { and, asc, eq, gt, gte, isNull, or } from "drizzle-orm";
import { doctorDateExceptions } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";

const columns = {
  id: doctorDateExceptions.id,
  date: doctorDateExceptions.date,
  kind: doctorDateExceptions.kind,
  startsAt: doctorDateExceptions.startsAt,
  endsAt: doctorDateExceptions.endsAt,
  note: doctorDateExceptions.note,
};

/** An id belongs to one doctor of one clinic; any other pair finds nothing. */
type Key = { doctorId: string; id: string };
const byKey = (clinicId: string, { doctorId, id }: Key) =>
  and(
    eq(doctorDateExceptions.clinicId, clinicId),
    eq(doctorDateExceptions.doctorId, doctorId),
    eq(doctorDateExceptions.id, id),
  );

/** `undefined` when the id already exists (replay of a create). */
export const insertException = (tx: Tx, row: typeof doctorDateExceptions.$inferInsert) =>
  tx
    .insert(doctorDateExceptions)
    .values(row)
    .onConflictDoNothing({ target: doctorDateExceptions.id })
    .returning(columns)
    .then(firstRow);

export type ExceptionRow = NonNullable<Awaited<ReturnType<typeof insertException>>>;

export const selectException = (tx: Tx, clinicId: string, key: Key) =>
  tx.select(columns).from(doctorDateExceptions).where(byKey(clinicId, key)).then(firstRow);

/** Row-locked, with its cancel state, for the cancel command. */
export const lockException = (tx: Tx, clinicId: string, key: Key) =>
  tx
    .select({ ...columns, cancelledAt: doctorDateExceptions.cancelledAt })
    .from(doctorDateExceptions)
    .where(byKey(clinicId, key))
    .for("update")
    .then(firstRow);

export const cancelException = (tx: Tx, clinicId: string, key: Key, userId: string) =>
  tx
    .update(doctorDateExceptions)
    .set({ cancelledAt: new Date(), cancelledBy: userId, updatedAt: new Date() })
    .where(byKey(clinicId, key));

type Page = {
  today: string;
  after: { sortKey: string; id: string } | undefined;
  limit: number;
};

/** A doctor's active entries from `today` on, by (date, id). */
export const selectUpcomingExceptions = (
  tx: Tx,
  clinicId: string,
  doctorId: string,
  { today, after, limit }: Page,
) =>
  tx
    .select(columns)
    .from(doctorDateExceptions)
    .where(
      and(
        eq(doctorDateExceptions.clinicId, clinicId),
        eq(doctorDateExceptions.doctorId, doctorId),
        isNull(doctorDateExceptions.cancelledAt),
        gte(doctorDateExceptions.date, today),
        after &&
          or(
            gt(doctorDateExceptions.date, after.sortKey),
            and(
              eq(doctorDateExceptions.date, after.sortKey),
              gt(doctorDateExceptions.id, after.id),
            ),
          ),
      ),
    )
    .orderBy(asc(doctorDateExceptions.date), asc(doctorDateExceptions.id))
    .limit(limit);
