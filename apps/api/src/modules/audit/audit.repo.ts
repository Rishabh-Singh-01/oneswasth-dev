import { auditEvents } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";

export type AuditRow = typeof auditEvents.$inferInsert;

/** Insert only: the table is append-only. The row carries its own clinic_id (RLS checks it too). */
export async function insertAuditEvent(tx: Tx, row: AuditRow): Promise<void> {
  await tx.insert(auditEvents).values(row);
}
