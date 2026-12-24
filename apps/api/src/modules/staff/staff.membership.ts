import { canTransitionMembership, type MembershipStatus, type Role } from "@oneswasth/shared";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { recordAudit } from "../audit";
import { lockClinicForSetup, refreshSetupStatus } from "../clinic";
import * as repo from "./staff.repo";

/**
 * Deactivate or reactivate one membership (the role only, never the user account). The pipeline
 * blocks the user's next request when no active membership is left. Reactivating needs the user
 * account to be active: bringing back an account the admin deactivated is a CLI job.
 */
export async function changeMembership(
  tx: Tx,
  ctx: ClinicCtx,
  input: { id: string; role: Role; to: MembershipStatus },
): Promise<void> {
  await lockClinicForSetup(tx, ctx.clinicId);
  const m = foundOr404(await repo.lockMembership(tx, ctx.clinicId, input.id, input.role));
  if (!canTransitionMembership(m.status, input.to)) {
    throw new AppError("invalid_transition", {
      detail: `The ${input.role} is already ${m.status}`,
    });
  }
  if (input.to === "active" && m.userStatus !== "active") {
    throw new AppError("invalid_transition", { detail: "The user account is deactivated" });
  }
  await repo.setMembershipStatus(tx, ctx.clinicId, input.id, input.to);
  await recordAudit(tx, ctx, {
    action: input.to === "active" ? "membership.reactivated" : "membership.deactivated",
    entityType: "membership",
    entityId: input.id,
    before: { status: m.status },
    after: { status: input.to, role: input.role },
  });
  await refreshSetupStatus(tx, ctx);
}
