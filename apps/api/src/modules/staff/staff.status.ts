import {
  type DeactivationImpact,
  type DoctorDetail,
  type MembershipStatus,
  setupChecklist,
} from "@oneswasth/shared";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { foundOr404 } from "../../lib/rows";
import { countComing, refreshFlags } from "../calendar";
import { clinicDateOf, loadSetupFacts } from "../clinic";
import { countActiveFollowUps } from "../follow-up-links";
import { countOpenVisits } from "../queue";
import { loadDoctorDetail } from "./staff.doctors";
import { changeMembership } from "./staff.membership";
import * as repo from "./staff.repo";

/** What deactivating this doctor would change (later phases add counts, API-EVO-1). */
export function getDeactivationImpact(
  ctx: ClinicCtx,
  doctorId: string,
): Promise<DeactivationImpact> {
  return withClinicTx(ctx, async (tx) => {
    const target = foundOr404(await repo.selectMembership(tx, ctx.clinicId, doctorId, "doctor"));
    const { clinicId } = ctx;
    const [facts, activeDoctors, blocks, openVisits, upcomingAppointments, activeFollowUps] =
      await Promise.all([
        loadSetupFacts(tx, clinicId),
        repo.countActiveDoctors(tx, ctx.clinicId),
        repo.selectActiveBlocks(tx, ctx.clinicId, doctorId),
        countOpenVisits(tx, ctx.clinicId, doctorId),
        countComing(tx, clinicId, doctorId),
        countActiveFollowUps(tx, clinicId, doctorId),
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
      upcomingAppointments,
      activeFollowUps,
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
    await refreshFlags(tx, ctx, { today: await clinicDateOf(tx, ctx.clinicId), doctorId });
    return loadDoctorDetail(tx, ctx.clinicId, doctorId);
  });
}
