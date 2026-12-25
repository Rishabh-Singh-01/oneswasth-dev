import type { Tx } from "../../db/with-clinic-tx";
import { countOpenByStatus } from "./queue.repo";

/** Patients still in a doctor's queues, for the deactivation warning. */
export async function countOpenVisits(tx: Tx, clinicId: string, doctorId: string) {
  const rows = await countOpenByStatus(tx, clinicId, doctorId);
  const countOf = (status: string) => rows.find((r) => r.status === status)?.count ?? 0;
  return { waitingVisits: countOf("waiting"), consultingVisits: countOf("consulting") };
}
