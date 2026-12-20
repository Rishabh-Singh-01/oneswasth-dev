import { type SetupFacts, type SetupStatus, setupChecklist } from "@oneswasth/shared";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { recordAudit } from "../audit";
import * as repo from "./clinic.repo";

/**
 * First lock of every setup mutation, in any module (BE-TX-3): the clinic row, then settings, then
 * doctor rows. Returns false if the clinic does not exist.
 */
export async function lockClinicForSetup(tx: Tx, clinicId: string): Promise<boolean> {
  return (await repo.lockClinic(tx, clinicId)) !== undefined;
}

/** The facts the setup checklist is computed from (see `setupChecklist` in shared). */
export async function loadSetupFacts(tx: Tx, clinicId: string): Promise<SetupFacts> {
  const facts = await repo.selectSetupFacts(tx, clinicId);
  if (!facts) {
    throw new Error("clinic not found while reading setup facts");
  }
  return facts;
}

/**
 * Keeps `clinics.setup_status` in step with the checklist, in the caller's transaction: it moves
 * between `setup_incomplete` and `pending_activation` and audits each change. It never touches
 * `active` (only the platform admin activates) and never changes access, which depends on the
 * subscription alone. Call it at the end of every setup mutation.
 */
export async function refreshSetupStatus(tx: Tx, ctx: ClinicCtx): Promise<SetupStatus> {
  const clinic = await repo.lockClinic(tx, ctx.clinicId);
  if (!clinic) {
    throw new Error("clinic not found while refreshing setup status");
  }
  if (clinic.setupStatus === "active") {
    return "active";
  }
  const { isComplete } = setupChecklist(await loadSetupFacts(tx, ctx.clinicId));
  const next: SetupStatus = isComplete ? "pending_activation" : "setup_incomplete";
  if (next !== clinic.setupStatus) {
    await repo.setSetupStatus(tx, ctx.clinicId, next);
    await recordAudit(tx, ctx, {
      action: "clinic.setup_status_changed",
      entityType: "clinic",
      entityId: ctx.clinicId,
      before: { setupStatus: clinic.setupStatus },
      after: { setupStatus: next },
    });
  }
  return next;
}
