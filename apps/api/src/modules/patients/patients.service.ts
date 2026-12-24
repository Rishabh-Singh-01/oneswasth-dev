import {
  cleanName,
  type PatientCountResponse,
  type PatientDetail,
  type PatientListResponse,
  type SearchPatientsRequest,
  type UpdatePatientRequest,
} from "@oneswasth/shared";
import { z } from "zod";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { decodeCursor, pageOf } from "../../lib/cursor";
import { foundOr404 } from "../../lib/rows";
import { actorOf, assertVersion, definedFields, hasChanges } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { clinicDateOf } from "../clinic";
import { assertNotFuture, patchedAge } from "./patients.age";
import { selectOpenCorrectionsOf } from "./patients.corrections.repo";
import { toCorrection, toPatientSummary } from "./patients.mapper";
import * as repo from "./patients.repo";
import { normalizeName, parseSearch, similarWords } from "./patients.search";

/** More open suggestions than this on one patient would not fit a screen anyway (BE-QRY-2). */
const MAX_OPEN_CORRECTIONS = 20;

/**
 * "Did you mean": how alike a typed word and a word of the name must be. Tune here. At 0.33,
 * "suneeta" finds "Sunita" and "mohamed" finds "Mohammad", but "ramesh" does not find "Suresh".
 */
const SUGGESTIONS = { minSimilarity: 0.33, limit: 5 };

/** A patient number as a cursor carries it: the column is a Postgres `integer`. */
const NumberKey = z
  .string()
  .regex(/^\d{1,10}$/)
  .transform(Number)
  .refine((n) => n <= 2_147_483_647);

export async function loadPatientDetail(
  tx: Tx,
  clinicId: string,
  patientId: string,
  today: string,
): Promise<PatientDetail> {
  const patient = foundOr404(await repo.selectPatient(tx, clinicId, patientId));
  const open = await selectOpenCorrectionsOf(tx, clinicId, patientId, MAX_OPEN_CORRECTIONS);
  return {
    ...toPatientSummary(patient, today),
    ...(patient.dob ? { dob: patient.dob } : {}),
    ...(patient.additionalContact ? { additionalContact: patient.additionalContact } : {}),
    registeredBy: patient.registeredBy,
    openCorrections: open.map(toCorrection),
    version: patient.version,
  };
}

export function searchPatients(
  ctx: ClinicCtx,
  body: SearchPatientsRequest,
): Promise<PatientListResponse> {
  const terms = parseSearch(body.query ?? "");
  const before = body.cursor ? decodeCursor(body.cursor, NumberKey).sortKey : undefined;
  return withClinicTx(ctx, async (tx) => {
    const today = await clinicDateOf(tx, ctx.clinicId);
    const rows = await repo.selectPatients(tx, ctx.clinicId, terms, before, body.limit + 1);
    const page = pageOf(rows, body.limit, (p) => String(p.patientNumber));
    const words = similarWords(terms);
    const similar =
      rows.length === 0 && before === undefined && words.length > 0
        ? await repo.selectSimilarNames(
            tx,
            ctx.clinicId,
            words,
            terms.filter((t) => t.kind === "digits"),
            SUGGESTIONS,
          )
        : [];
    return {
      ...page,
      items: page.items.map((p) => toPatientSummary(p, today)),
      ...(similar.length > 0
        ? { suggestions: similar.map((p) => toPatientSummary(p, today)) }
        : {}),
    };
  });
}

export function getPatientCount(ctx: ClinicCtx): Promise<PatientCountResponse> {
  return withClinicTx(ctx, async (tx) => ({ count: await repo.countPatients(tx, ctx.clinicId) }));
}

export function getPatient(ctx: ClinicCtx, patientId: string): Promise<PatientDetail> {
  return withClinicTx(ctx, async (tx) =>
    loadPatientDetail(tx, ctx.clinicId, patientId, await clinicDateOf(tx, ctx.clinicId)),
  );
}

/** Edits the registration. The audit row keeps the old and new values: it is the only history. */
export function updatePatient(
  ctx: ClinicCtx,
  patientId: string,
  body: UpdatePatientRequest,
): Promise<PatientDetail> {
  return withClinicTx(ctx, async (tx) => {
    const stored = foundOr404(await repo.lockPatient(tx, ctx.clinicId, patientId));
    assertVersion(stored.version, body.expectedVersion);
    const today = await clinicDateOf(tx, ctx.clinicId);
    assertNotFuture(body.dob, today);

    const { expectedVersion: _v, dob, ageYears, ...rest } = body;
    const before = {
      fullName: stored.fullName,
      mobileE164: stored.mobileE164,
      gender: stored.gender,
      additionalContact: stored.additionalContact,
      dob: stored.dob,
      ageYears: stored.ageYears,
      ageRecordedOn: stored.ageRecordedOn,
    };
    const after = {
      ...before,
      ...definedFields(rest),
      ...patchedAge(stored, { dob, ageYears }, today),
    };
    after.fullName = cleanName(after.fullName);
    if (hasChanges(before, after)) {
      await repo.updatePatient(tx, ctx.clinicId, patientId, actorOf(ctx), {
        ...after,
        nameSearch: normalizeName(after.fullName),
      });
      await recordAudit(tx, ctx, {
        action: "patient.updated",
        entityType: "patient",
        entityId: patientId,
        before,
        after,
      });
    }
    return loadPatientDetail(tx, ctx.clinicId, patientId, today);
  });
}
