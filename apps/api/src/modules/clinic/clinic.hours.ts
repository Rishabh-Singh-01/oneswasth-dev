import {
  type ClinicHoursBlock,
  type ClinicHoursResponse,
  newId,
  type UpdateClinicHoursRequest,
} from "@oneswasth/shared";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { foundOr404 } from "../../lib/rows";
import { actorOf, assertVersion } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { refreshFlags } from "../calendar";
import { toHoursResponse } from "./clinic.mapper";
import * as repo from "./clinic.repo";
import { lockClinicForSetup, refreshSetupStatus } from "./clinic.setup";
import { clinicDateOf } from "./clinic.today";

export function getHours(ctx: ClinicCtx): Promise<ClinicHoursResponse> {
  return withClinicTx(ctx, async (tx) => {
    const { settings } = foundOr404(await repo.selectClinicWithSettings(tx, ctx.clinicId));
    return toHoursResponse(await repo.selectActiveHours(tx, ctx.clinicId), settings.hoursVersion);
  });
}

/**
 * Replaces the whole week. The old rows are retired, not deleted, so the hours that applied on a
 * given date stay known. Lock order: clinic, then settings (BE-TX-3).
 */
export function updateHours(
  ctx: ClinicCtx,
  body: UpdateClinicHoursRequest,
): Promise<ClinicHoursResponse> {
  return withClinicTx(ctx, async (tx) => {
    await lockClinicForSetup(tx, ctx.clinicId);
    const settings = foundOr404(await repo.lockSettings(tx, ctx.clinicId));
    assertVersion(settings.hoursVersion, body.expectedVersion);
    const actor = actorOf(ctx);
    const previous = await repo.selectActiveHours(tx, ctx.clinicId);
    await repo.retireActiveHours(tx, ctx.clinicId);
    await repo.insertHours(
      tx,
      body.weekly.map((b: ClinicHoursBlock) => ({
        id: newId(),
        clinicId: ctx.clinicId,
        weekday: b.weekday,
        opensAt: b.opensAt,
        closesAt: b.closesAt,
        createdBy: actor,
      })),
    );
    await repo.bumpHoursVersion(tx, ctx.clinicId, actor);
    await recordAudit(tx, ctx, {
      action: "clinic.hours_updated",
      entityType: "clinic",
      entityId: ctx.clinicId,
      before: { weekly: toHoursResponse(previous, 0).weekly },
      after: { weekly: body.weekly },
    });
    await refreshSetupStatus(tx, ctx);
    await refreshFlags(tx, ctx, { today: await clinicDateOf(tx, ctx.clinicId) });
    return toHoursResponse(
      await repo.selectActiveHours(tx, ctx.clinicId),
      settings.hoursVersion + 1,
    );
  });
}
