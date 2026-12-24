import { type CreatePatientRequest, cleanName, type PatientDetail } from "@oneswasth/shared";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { actorOf } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { clinicDateOf } from "../clinic";
import { ageFacts, assertNotFuture } from "./patients.age";
import { matchDuplicates } from "./patients.duplicates";
import * as repo from "./patients.repo";
import { normalizeName } from "./patients.search";
import { loadPatientDetail } from "./patients.service";

/** The first patient of a clinic is PAT-1001. */
const NUMBER_BEFORE_FIRST = 1000;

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
      return { patient: await loadPatientDetail(tx, clinicId, body.id, today), created: false };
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
    return { patient: await loadPatientDetail(tx, clinicId, body.id, today), created: true };
  });
}
