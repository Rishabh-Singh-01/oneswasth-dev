import type { DocumentCounts } from "@oneswasth/shared";
import type { Tx } from "../../db/with-clinic-tx";
import { selectCountsOfVisits } from "./documents.counts.repo";

const NONE: DocumentCounts = { prescriptions: 0, medicalReports: 0, others: 0 };

/** What each of these visits has on file; every id gets an answer. */
export async function documentCountsOf(
  tx: Tx,
  clinicId: string,
  visitIds: string[],
): Promise<(visitId: string) => DocumentCounts> {
  const rows = visitIds.length > 0 ? await selectCountsOfVisits(tx, clinicId, visitIds) : [];
  const byVisit = new Map(rows.map(({ visitId, ...counts }) => [visitId, counts]));
  return (visitId) => byVisit.get(visitId) ?? NONE;
}
