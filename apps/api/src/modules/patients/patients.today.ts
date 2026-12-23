import type { Tx } from "../../db/with-clinic-tx";
import { clinicToday } from "../../lib/clinic-date";
import { AppError } from "../../lib/errors";
import { selectTimezone } from "./patients.repo";

/** Today's date at this clinic, from the DB clock. */
export async function clinicDateOf(tx: Tx, clinicId: string): Promise<string> {
  const timezone = await selectTimezone(tx, clinicId);
  if (!timezone) {
    throw new AppError("not_found");
  }
  return clinicToday(tx, timezone);
}
