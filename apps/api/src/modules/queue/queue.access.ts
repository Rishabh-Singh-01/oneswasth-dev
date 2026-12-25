import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { actorOf } from "../../lib/service-utils";
import { selectOwnDoctorId } from "./queue.doctors.repo";
import type { VisitRow } from "./queue.repo";

/** An earlier day's visit can only end; it takes no part in today's queues. */
export function assertToday(visit: VisitRow, today: string): void {
  if (visit.clinicDate !== today) {
    throw new AppError("invalid_transition", { detail: "The visit is from an earlier day" });
  }
}

/** A doctor works on their own visits only; reception on all. Another clinic's visit was a 404. */
export async function assertOwnVisit(tx: Tx, ctx: ClinicCtx, doctorId: string | null) {
  if (ctx.roles.includes("receptionist")) {
    return;
  }
  const own = await selectOwnDoctorId(tx, ctx.clinicId, actorOf(ctx));
  if (!own || own.id !== doctorId) {
    throw new AppError("forbidden", { detail: "Another doctor's queue" });
  }
}
