import type { UpdatePatientRequest } from "@oneswasth/shared";
import { AppError } from "../../lib/errors";

export const assertNotFuture = (dob: string | null | undefined, today: string): void => {
  if (dob && dob > today) {
    throw new AppError("validation_failed", { detail: "The date of birth is in the future" });
  }
};

/** Only one age fact is stored: a date of birth wins over an age, which is kept with its day. */
export const ageFacts = (dob: string | null, ageYears: number | null, today: string) =>
  dob || ageYears === null
    ? { dob, ageYears: null, ageRecordedOn: null }
    : { dob: null, ageYears, ageRecordedOn: today };

type AgePatch = Pick<UpdatePatientRequest, "dob" | "ageYears">;
type StoredAge = { dob: string | null; ageYears: number | null; ageRecordedOn: string | null };

/**
 * The stored age facts after an edit, and nothing else: the caller spreads them over the other
 * changes. An edit that touches neither fact keeps the recorded day.
 */
export function patchedAge(stored: StoredAge, patch: AgePatch, today: string): StoredAge {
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
  };
}
