import type {
  CreatePatientRequest,
  PatientCountResponse,
  PatientDetail,
  PatientListResponse,
  SearchPatientsRequest,
  UpdatePatientRequest,
} from "@oneswasth/shared";
import { z } from "zod";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { decodeCursor, pageOf } from "../../lib/cursor";
import { AppError } from "../../lib/errors";
import { actorOf, definedFields } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { toCorrection } from "./patients.corrections";
import { matchDuplicates } from "./patients.duplicates";
import { toPatientSummary } from "./patients.mapper";
import * as repo from "./patients.repo";
import { cleanName, normalizeName, parseSearch, similarWords } from "./patients.search";
import { clinicDateOf } from "./patients.today";

/** The first patient of a clinic is PAT-1001. */
const NUMBER_BEFORE_FIRST = 1000;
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

const assertNotFuture = (dob: string | null | undefined, today: string): void => {
  if (dob && dob > today) {
    throw new AppError("validation_failed", { detail: "The date of birth is in the future" });
  }
};

/** Only one age fact is stored: a date of birth wins over an age, which is kept with its day. */
const ageFacts = (dob: string | null, ageYears: number | null, today: string) =>
  dob || ageYears === null
    ? { dob, ageYears: null, ageRecordedOn: null }
    : { dob: null, ageYears, ageRecordedOn: today };

async function loadDetail(
  tx: Tx,
  clinicId: string,
  patientId: string,
  today: string,
): Promise<PatientDetail> {
  const patient = await repo.selectPatient(tx, clinicId, patientId);
  if (!patient) {
    throw new AppError("not_found");
  }
  const open = await repo.selectOpenCorrectionsOf(tx, clinicId, patientId, MAX_OPEN_CORRECTIONS);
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
    loadDetail(tx, ctx.clinicId, patientId, await clinicDateOf(tx, ctx.clinicId)),
  );
}

/**
 * Registers a patient. The clinic's counter row is locked first (BE-TX-3), which serialises
 * registrations: two people registering the same patient at once cannot both pass the duplicate
 * check, and a replay or a refusal uses up no number.
 */
export function registerPatient(
  ctx: ClinicCtx,
  body: CreatePatientRequest,
): Promise<{ patient: PatientDetail; created: boolean }> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const last = await repo.lockCounter(tx, clinicId, NUMBER_BEFORE_FIRST);
    const today = await clinicDateOf(tx, clinicId);
    if (await repo.selectPatient(tx, clinicId, body.id)) {
      return { patient: await loadDetail(tx, clinicId, body.id, today), created: false };
    }
    assertNotFuture(body.dob, today);

    const fullName = cleanName(body.fullName);
    const shown = new Set(body.acknowledgedDuplicateIds);
    const matched = await matchDuplicates(tx, clinicId, { ...body, fullName }, today);
    if (matched.some((m) => !shown.has(m.id))) {
      throw new AppError("possible_duplicate", {
        detail: "A possible duplicate was not acknowledged",
      });
    }

    const patientNumber = last + 1;
    const inserted = await repo.insertPatient(tx, {
      id: body.id,
      clinicId,
      patientNumber,
      fullName,
      nameSearch: normalizeName(fullName),
      ...ageFacts(body.dob ?? null, body.ageYears ?? null, today),
      gender: body.gender ?? null,
      mobileE164: body.mobileE164 ?? null,
      additionalContact: body.additionalContact ?? null,
      createdBy: actorOf(ctx),
    });
    if (!inserted) {
      throw new AppError("validation_failed", { detail: "The id is already in use" });
    }
    await repo.setCounter(tx, clinicId, patientNumber);
    await recordAudit(tx, ctx, {
      action: "patient.registered",
      entityType: "patient",
      entityId: body.id,
      after: { patientNumber, acknowledgedDuplicateIds: matched.map((m) => m.id) },
    });
    return { patient: await loadDetail(tx, clinicId, body.id, today), created: true };
  });
}

type AgePatch = Pick<UpdatePatientRequest, "dob" | "ageYears">;
type StoredAge = { dob: string | null; ageYears: number | null; ageRecordedOn: string | null };

/** The stored age facts after an edit. An edit that touches neither fact keeps the recorded day. */
function patchedAge(stored: StoredAge, patch: AgePatch, today: string): StoredAge {
  if (patch.dob) {
    return ageFacts(patch.dob, null, today);
  }
  if (patch.ageYears !== undefined && patch.ageYears !== null) {
    return ageFacts(null, patch.ageYears, today);
  }
  return {
    dob: patch.dob === null ? null : stored.dob,
    ageYears: patch.ageYears === null ? null : stored.ageYears,
    ageRecordedOn: patch.ageYears === null ? null : stored.ageRecordedOn,
  }; // only the age facts: the caller spreads this over the other changes
}

/** Edits the registration. The audit row keeps the old and new values: it is the only history. */
export function updatePatient(
  ctx: ClinicCtx,
  patientId: string,
  body: UpdatePatientRequest,
): Promise<PatientDetail> {
  return withClinicTx(ctx, async (tx) => {
    const stored = await repo.lockPatient(tx, ctx.clinicId, patientId);
    if (!stored) {
      throw new AppError("not_found");
    }
    if (stored.version !== body.expectedVersion) {
      throw new AppError("stale_version");
    }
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
    if (JSON.stringify(before) !== JSON.stringify(after)) {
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
    return loadDetail(tx, ctx.clinicId, patientId, today);
  });
}
