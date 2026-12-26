import { sql } from "drizzle-orm";
import type { Tx } from "./with-clinic-tx";

/** What changed. A browser reads again whatever it shows of it. */
type SignalEntity =
  "visit" | "availability" | "clinic_day" | "appointment" | "follow_up" | "document";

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
