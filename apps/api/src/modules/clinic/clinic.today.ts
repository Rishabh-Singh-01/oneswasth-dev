import type { Tx } from "../../db/with-clinic-tx";
import { foundOr404 } from "../../lib/rows";
import { selectToday } from "./clinic.repo";

/** Today's date at this clinic, from the DB clock. */
export const clinicDateOf = async (tx: Tx, clinicId: string): Promise<string> =>
  foundOr404(await selectToday(tx, clinicId)).today;
