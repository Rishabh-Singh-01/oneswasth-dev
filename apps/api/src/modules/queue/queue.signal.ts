import { sql } from "drizzle-orm";
import type { Tx } from "../../db/with-clinic-tx";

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
