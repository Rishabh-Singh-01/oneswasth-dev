import {
  type ClinicResponse,
  type SetupResponse,
  setupChecklist,
  type UpdateClinicRequest,
  type UpdateClinicSettingsRequest,
} from "@oneswasth/shared";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { foundOr404 } from "../../lib/rows";
import { actorOf, assertVersion, definedFields, hasChanges } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { toClinicResponse } from "./clinic.mapper";
import * as repo from "./clinic.repo";
import { loadSetupFacts, lockClinicForSetup, refreshSetupStatus } from "./clinic.setup";

async function loadClinicResponse(tx: Tx, clinicId: string): Promise<ClinicResponse> {
  const { clinic, settings } = foundOr404(await repo.selectClinicWithSettings(tx, clinicId));
  return toClinicResponse(clinic, settings);
}

export function getClinic(ctx: ClinicCtx): Promise<ClinicResponse> {
  return withClinicTx(ctx, (tx) => loadClinicResponse(tx, ctx.clinicId));
}

export function updateClinicProfile(
  ctx: ClinicCtx,
  body: UpdateClinicRequest,
): Promise<ClinicResponse> {
  return withClinicTx(ctx, async (tx) => {
    const clinic = await lockClinicForSetup(tx, ctx.clinicId);
    assertVersion(clinic.version, body.expectedVersion);
    const { expectedVersion: _v, ...patch } = body;
    const next = definedFields(patch);
    const before = {
      name: clinic.name,
      address: clinic.address,
      city: clinic.city,
      primaryPhoneE164: clinic.primaryPhone,
      email: clinic.email,
    };
    const after = { ...before, ...next };
    if (hasChanges(before, after)) {
      await repo.updateClinicProfile(tx, ctx.clinicId, {
        name: after.name,
        address: after.address,
        city: after.city,
        primaryPhone: after.primaryPhoneE164,
        email: after.email,
      });
      await recordAudit(tx, ctx, {
        action: "clinic.profile_updated",
        entityType: "clinic",
        entityId: ctx.clinicId,
        before,
        after,
      });
      await refreshSetupStatus(tx, ctx);
    }
    return loadClinicResponse(tx, ctx.clinicId);
  });
}

export function updateClinicSettings(
  ctx: ClinicCtx,
  body: UpdateClinicSettingsRequest,
): Promise<ClinicResponse> {
  return withClinicTx(ctx, async (tx) => {
    await lockClinicForSetup(tx, ctx.clinicId);
    const settings = foundOr404(await repo.lockSettings(tx, ctx.clinicId));
    assertVersion(settings.version, body.expectedVersion);
    const { expectedVersion: _v, ...patch } = body;
    const before = {
      receptionPhoneE164: settings.receptionPhoneE164,
      whatsappNumberE164: settings.whatsappNumberE164,
      locationUrl: settings.locationUrl,
      defaultReminderChannel: settings.defaultReminderChannel,
    };
    const after = { ...before, ...definedFields(patch) };
    if (hasChanges(before, after)) {
      await repo.updateSettings(tx, ctx.clinicId, actorOf(ctx), after);
      await recordAudit(tx, ctx, {
        action: "clinic.settings_updated",
        entityType: "clinic",
        entityId: ctx.clinicId,
        before,
        after,
      });
    }
    return loadClinicResponse(tx, ctx.clinicId);
  });
}

export function getSetup(ctx: ClinicCtx): Promise<SetupResponse> {
  return withClinicTx(ctx, async (tx) => {
    const { clinic } = foundOr404(await repo.selectClinicWithSettings(tx, ctx.clinicId));
    const checklist = setupChecklist(await loadSetupFacts(tx, ctx.clinicId));
    return { status: clinic.setupStatus, ...checklist };
  });
}
