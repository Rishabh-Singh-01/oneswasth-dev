import type { PatientListItem, RecentlySeenResponse } from "@oneswasth/shared";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { foundOr404 } from "../../lib/rows";
import { actorOf } from "../../lib/service-utils";
import { clinicDateOf } from "../clinic";
import { selectOwnDoctorId } from "../queue";
import { lastVisitsOf, recentlySeenBy } from "../visits";
import { toPatientSummary } from "./patients.mapper";
import { type SummaryRow, selectPatientsById } from "./patients.repo";

/** One screen of a doctor's search; anyone else is found by typing. */
const RECENTLY_SEEN = 20;

/** Patient rows as a list shows them, with when each was last seen (one query for all of them). */
export async function toListItems(
  tx: Tx,
  clinicId: string,
  rows: SummaryRow[],
  today: string,
): Promise<PatientListItem[]> {
  const lastVisits = await lastVisitsOf(
    tx,
    clinicId,
    rows.map((p) => p.id),
  );
  return rows.map((p) => {
    const lastVisit = lastVisits.get(p.id);
    return { ...toPatientSummary(p, today), ...(lastVisit ? { lastVisit } : {}) };
  });
}

/** The patients the signed-in doctor saw last, newest first. */
export function listRecentlySeen(ctx: ClinicCtx): Promise<RecentlySeenResponse> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const own = foundOr404(await selectOwnDoctorId(tx, clinicId, actorOf(ctx)));
    const ids = await recentlySeenBy(tx, clinicId, own.id, RECENTLY_SEEN);
    const rows = ids.length > 0 ? await selectPatientsById(tx, clinicId, ids) : [];
    rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    return { items: await toListItems(tx, clinicId, rows, await clinicDateOf(tx, clinicId)) };
  });
}
