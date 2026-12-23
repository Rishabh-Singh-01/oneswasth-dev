import {
  type CorrectionStatus,
  canTransitionCorrection,
  type PatientCorrection,
  type PatientCorrectionListQuery,
  type PatientCorrectionListResponse,
  type SuggestCorrectionRequest,
} from "@oneswasth/shared";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { decodeCursor, pageOf } from "../../lib/cursor";
import { AppError } from "../../lib/errors";
import { actorOf } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import * as repo from "./patients.repo";

type CorrectionRow = Omit<PatientCorrection, "suggestedAt"> & { createdAt: Date };

export const toCorrection = (c: CorrectionRow): PatientCorrection => ({
  id: c.id,
  patientId: c.patientId,
  note: c.note,
  status: c.status,
  suggestedBy: c.suggestedBy,
  suggestedAt: c.createdAt.toISOString(),
});

/** A doctor tells reception what is wrong with a record. The note stays out of the audit row. */
export function suggestCorrection(
  ctx: ClinicCtx,
  patientId: string,
  body: SuggestCorrectionRequest,
): Promise<{ correction: PatientCorrection; created: boolean }> {
  return withClinicTx(ctx, async (tx) => {
    if (!(await repo.selectPatient(tx, ctx.clinicId, patientId))) {
      throw new AppError("not_found");
    }
    const inserted = await repo.insertCorrection(tx, {
      id: body.id,
      clinicId: ctx.clinicId,
      patientId,
      note: body.note,
      suggestedBy: actorOf(ctx),
    });
    const row = await repo.selectCorrection(tx, ctx.clinicId, body.id);
    if (!row || row.patientId !== patientId) {
      throw new AppError("validation_failed", { detail: "The id is already in use" });
    }
    if (inserted) {
      await recordAudit(tx, ctx, {
        action: "patient_correction.suggested",
        entityType: "patient_correction",
        entityId: body.id,
        after: { patientId },
      });
    }
    return { correction: toCorrection(row), created: Boolean(inserted) };
  });
}

export function listOpenCorrections(
  ctx: ClinicCtx,
  query: PatientCorrectionListQuery,
): Promise<PatientCorrectionListResponse> {
  return withClinicTx(ctx, async (tx) => {
    const after = query.cursor ? decodeCursor(query.cursor).id : undefined;
    const rows = await repo.selectOpenCorrections(tx, ctx.clinicId, after, query.limit + 1);
    const page = pageOf(rows, query.limit, (c) => c.id);
    return {
      ...page,
      items: page.items.map((c) => ({
        ...toCorrection(c),
        patientName: c.patientName,
        patientNumber: c.patientNumber,
      })),
    };
  });
}

/** Closes a suggestion. The patient itself is edited separately, by hand. */
export function resolveCorrection(
  ctx: ClinicCtx,
  correctionId: string,
  to: Exclude<CorrectionStatus, "open">,
): Promise<PatientCorrection> {
  return withClinicTx(ctx, async (tx) => {
    const locked = await repo.lockCorrection(tx, ctx.clinicId, correctionId);
    if (!locked) {
      throw new AppError("not_found");
    }
    if (!canTransitionCorrection(locked.status, to)) {
      throw new AppError("invalid_transition", {
        detail: `The suggestion is already ${locked.status}`,
      });
    }
    await repo.resolveCorrection(tx, ctx.clinicId, correctionId, actorOf(ctx), to);
    await recordAudit(tx, ctx, {
      action: `patient_correction.${to}`,
      entityType: "patient_correction",
      entityId: correctionId,
      before: { status: locked.status },
      after: { status: to, patientId: locked.patientId },
    });
    const row = await repo.selectCorrection(tx, ctx.clinicId, correctionId);
    if (!row) {
      throw new AppError("not_found");
    }
    return toCorrection(row);
  });
}
