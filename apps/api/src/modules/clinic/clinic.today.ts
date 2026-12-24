import type { Tx } from "../../db/with-clinic-tx";
import { clinicToday } from "../../lib/clinic-date";
import { foundOr404 } from "../../lib/rows";
import { selectTimezone } from "./clinic.repo";

/** Today's date at this clinic, from the DB clock. */
export async function clinicDateOf(tx: Tx, clinicId: string): Promise<string> {
  return clinicToday(tx, foundOr404(await selectTimezone(tx, clinicId)));
}
