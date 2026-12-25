import {
  type DeactivationImpact,
  type DoctorDetail,
  type MembershipStatus,
  setupChecklist,
} from "@oneswasth/shared";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { foundOr404 } from "../../lib/rows";
import { loadSetupFacts } from "../clinic";
import { countOpenVisits } from "../queue";
import { loadDoctorDetail } from "./staff.doctors";
import { changeMembership } from "./staff.membership";
import * as repo from "./staff.repo";

/** What deactivating this doctor would change today (later phases add counts, API-EVO-1). */
export function getDeactivationImpact(
  ctx: ClinicCtx,
  doctorId: string,
): Promise<DeactivationImpact> {
  return withClinicTx(ctx, async (tx) => {
    const target = foundOr404(await repo.selectMembership(tx, ctx.clinicId, doctorId, "doctor"));
    const [facts, activeDoctors, blocks, openVisits] = await Promise.all([
      loadSetupFacts(tx, ctx.clinicId),
      repo.countActiveDoctors(tx, ctx.clinicId),
      repo.selectActiveBlocks(tx, ctx.clinicId, doctorId),
      countOpenVisits(tx, ctx.clinicId, doctorId),
    ]);
    const counts = target.status === "active" && target.userStatus === "active";
    const after = {
      ...facts,
      scheduledActiveDoctors: facts.scheduledActiveDoctors - (counts && blocks.length > 0 ? 1 : 0),
    };
    return {
      activeDoctorsAfter: activeDoctors - (counts ? 1 : 0),
      setupBecomesIncomplete: setupChecklist(facts).isComplete && !setupChecklist(after).isComplete,
      isSelf: target.userId === ctx.userId,
      weeklyBlocksKept: blocks.length,
      ...openVisits,
    };
  });
}

export function setDoctorStatus(
  ctx: ClinicCtx,
  doctorId: string,
  to: MembershipStatus,
): Promise<DoctorDetail> {
  return withClinicTx(ctx, async (tx) => {
    await changeMembership(tx, ctx, { id: doctorId, role: "doctor", to });
    return loadDoctorDetail(tx, ctx.clinicId, doctorId);
  });
}
