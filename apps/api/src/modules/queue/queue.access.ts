import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { actorOf } from "../../lib/service-utils";
import { selectOwnDoctorId } from "./queue.doctors.repo";
import { selectPatientId, type VisitRow } from "./queue.repo";

/** An earlier day's visit can only end; it takes no part in today's queues. */
export function assertToday(visit: VisitRow, today: string): void {
  if (visit.clinicDate !== today) {
    throw new AppError("invalid_transition", { detail: "The visit is from an earlier day" });
  }
}

/** The caller's doctor id (= their active doctor membership); `undefined` for anyone else. */
export const ownDoctorIdOf = async (tx: Tx, ctx: ClinicCtx): Promise<string | undefined> =>
  (await selectOwnDoctorId(tx, ctx.clinicId, actorOf(ctx)))?.id;

/** A doctor works on their own visits only; reception on all. Another clinic's visit was a 404. */
export async function assertOwnVisit(tx: Tx, ctx: ClinicCtx, doctorId: string | null) {
  if (ctx.roles.includes("receptionist")) {
    return;
  }
  const own = await ownDoctorIdOf(tx, ctx);
  if (!own || own !== doctorId) {
    throw new AppError("forbidden", { detail: "Another doctor's queue" });
  }
}

/** 404 for a patient this clinic does not have. */
export async function assertPatientExists(tx: Tx, clinicId: string, patientId: string) {
  foundOr404(await selectPatientId(tx, clinicId, patientId));
}
