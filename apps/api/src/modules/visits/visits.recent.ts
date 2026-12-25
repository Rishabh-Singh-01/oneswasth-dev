import type { LastVisit } from "@oneswasth/shared";
import type { Tx } from "../../db/with-clinic-tx";
import { toLastVisit } from "./visits.mapper";
import * as repo from "./visits.repo";

/** How many of a doctor's newest visits are searched for different patients. */
const VISITS_LOOKED_AT = 200;

/** When each patient was last seen by a doctor, by patient id. Never seen: not in the map. */
export async function lastVisitsOf(
  tx: Tx,
  clinicId: string,
  patientIds: string[],
): Promise<Map<string, LastVisit>> {
  if (patientIds.length === 0) {
    return new Map();
  }
  const rows = await repo.selectLastVisits(tx, clinicId, patientIds);
  return new Map(rows.map((v) => [v.patientId, toLastVisit(v)]));
}

/** The ids of the patients this doctor saw last, newest first, each once. */
export async function recentlySeenBy(
  tx: Tx,
  clinicId: string,
  doctorId: string,
  limit: number,
): Promise<string[]> {
  const rows = await repo.selectSeenPatientIds(tx, clinicId, doctorId, VISITS_LOOKED_AT);
  return [...new Set(rows.map((r) => r.patientId))].slice(0, limit);
}
