import { z } from "zod";

export const Gender = z.enum(["male", "female", "other"]);
export type Gender = z.infer<typeof Gender>;

/** `1042` → `PAT-1042`: the patient id people see and say (DOM-ID-1). */
export const formatPatientNumber = (n: number): string => `PAT-${n}`;

/** Full years from one calendar day to another (`YYYY-MM-DD`). A 29 Feb counts from 1 March. */
function fullYears(from: string, to: string): number {
  const years = Number(to.slice(0, 4)) - Number(from.slice(0, 4));
  return to.slice(5) < from.slice(5) ? years - 1 : years;
}

/** What is stored about a patient's age: a date of birth, or an age and the day it was told. */
export type AgeFacts = {
  dob: string | null;
  ageYears: number | null;
  ageRecordedOn: string | null;
};

/** The patient's age on `today` (the clinic's date), or `null` when neither fact is known. */
export function ageOn(facts: AgeFacts, today: string): number | null {
  if (facts.dob) {
    return Math.max(0, fullYears(facts.dob, today));
  }
  if (facts.ageYears === null || !facts.ageRecordedOn) {
    return null;
  }
  return facts.ageYears + Math.max(0, fullYears(facts.ageRecordedOn, today));
}
