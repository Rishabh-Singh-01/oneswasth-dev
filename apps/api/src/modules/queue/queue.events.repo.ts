import { and, eq, sql } from "drizzle-orm";
import { visitQueueEvents, visitStatusEvents } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";

export const insertStatusEvents = (tx: Tx, rows: (typeof visitStatusEvents.$inferInsert)[]) =>
  tx.insert(visitStatusEvents).values(rows);

export const selectLatestStatusEvent = (tx: Tx, clinicId: string, visitId: string) =>
  tx
    .select()
    .from(visitStatusEvents)
    .where(and(eq(visitStatusEvents.clinicId, clinicId), eq(visitStatusEvents.visitId, visitId)))
    .orderBy(sql`${visitStatusEvents.id} desc`)
    .limit(1)
    .then(firstRow);

export const insertQueueEvent = (tx: Tx, row: typeof visitQueueEvents.$inferInsert) =>
  tx.insert(visitQueueEvents).values(row);
