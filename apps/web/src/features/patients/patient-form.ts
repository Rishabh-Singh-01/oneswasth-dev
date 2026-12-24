import {
  formatIndianMobile,
  normalizeIndianMobile,
  type PatientDetail,
  type UpdatePatientRequest,
} from "@oneswasth/shared";
import { ApiError } from "../../lib/api/client";
import { changedFields } from "../../lib/form";

/** The registration form's fields, as text and named like the API's fields. */
export type PatientValues = Record<
  "fullName" | "mobileE164" | "gender" | "ageYears" | "dob" | "additionalContact",
  string
>;

export const EMPTY_PATIENT: PatientValues = {
  fullName: "",
  mobileE164: "",
  gender: "",
  ageYears: "",
  dob: "",
  additionalContact: "",
};

/**
 * The form's first values from what was typed in the search: the words are the name, a complete
 * mobile is the mobile. Part of a mobile or a patient id is of no use to a new registration.
 */
export function valuesFromSearch(typed: string): PatientValues {
  const text = typed.trim();
  if (/^pat[\s-]*\d+$/i.test(text)) {
    return EMPTY_PATIENT;
  }
  const words = text.split(/\s+/);
  const isName = (w: string) => /\p{L}/u.test(w);
  const mobile = normalizeIndianMobile(words.filter((w) => !isName(w)).join(" "));
  const name = words.filter(isName).join(" ");
  return {
    ...EMPTY_PATIENT,
    // People search in lower case; a record starts each word with a capital.
    fullName: name.replace(/(?<=^|\s)\p{Ll}/gu, (c) => c.toUpperCase()),
    mobileE164: mobile ? mobileText(mobile) : "",
  };
}

/** The ten digits as `98230 44120`: the field shows `+91` in front of them. */
const mobileText = (e164: string) => formatIndianMobile(e164).replace("+91 ", "");
const toMobile = (text: string) => normalizeIndianMobile(text) ?? text;
const toAge = (text: string) => Number(text);

/** A date of birth replaces an age, so only one of the two is shown for a patient. */
export const valuesOf = (p: PatientDetail): PatientValues => ({
  fullName: p.fullName,
  mobileE164: p.mobileE164 ? mobileText(p.mobileE164) : "",
  gender: p.gender ?? "",
  ageYears: p.dob || p.ageYears === undefined ? "" : String(p.ageYears),
  dob: p.dob ?? "",
  additionalContact: p.additionalContact ?? "",
});

/** The filled-in fields as the API wants them; what is not valid yet is left for the schema. */
const filled = (v: PatientValues) => {
  const { fullName, ...rest } = changedFields(v, EMPTY_PATIENT, {
    mobileE164: toMobile,
    ageYears: toAge,
  });
  return { fullName: fullName ?? "", ...rest };
};

export const toCreate = (id: string, acknowledgedDuplicateIds: string[]) => (v: PatientValues) => ({
  id,
  ...filled(v),
  acknowledgedDuplicateIds,
});

export const toUpdate = (p: PatientDetail) => (v: PatientValues) =>
  ({
    expectedVersion: p.version,
    ...changedFields(v, valuesOf(p), { mobileE164: toMobile, ageYears: toAge }),
  }) as UpdatePatientRequest;

/** While typing, a name of fewer letters matches too many people to be worth a check. */
const MIN_NAME_LETTERS = 3;

/**
 * What to ask the duplicate check, as JSON text (so it can be debounced and be a query key), or ""
 * when there is too little to go on. `force` asks anyway: the API has just refused this patient.
 */
export function probeOf(v: PatientValues, force: boolean): string {
  const fullName = v.fullName.trim();
  const mobileE164 = normalizeIndianMobile(v.mobileE164);
  const enough = [...fullName].length >= MIN_NAME_LETTERS || mobileE164;
  if (!(enough || (force && fullName))) {
    return "";
  }
  const age = v.ageYears.trim() === "" ? undefined : Number(v.ageYears);
  const ageYears = Number.isInteger(age) && age !== undefined && age >= 0 && age <= 120;
  return JSON.stringify({
    ...(fullName ? { fullName: fullName.slice(0, 120) } : {}),
    ...(mobileE164 ? { mobileE164 } : {}),
    ...(v.gender ? { gender: v.gender } : {}),
    ...(v.dob >= "1900-01-01" && v.dob.length === 10 ? { dob: v.dob } : {}),
    ...(ageYears ? { ageYears: age } : {}),
  });
}

/**
 * True when the API refused a form that passed the shared schema because of its date of birth: only
 * the server knows the clinic's date, so only it can tell that a date is in the future (ADR §8).
 */
export const isDobRefused = (error: unknown, v: Pick<PatientValues, "dob">): boolean =>
  error instanceof ApiError && error.code === "validation_failed" && v.dob !== "";
