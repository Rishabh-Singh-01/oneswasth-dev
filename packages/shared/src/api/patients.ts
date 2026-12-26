import { z } from "zod";
import { FullName, Instant, NOT_EMPTY, text, Version } from "../contract";
import { CorrectionStatus } from "../domain/correction";
import { Gender } from "../domain/patient";
import { MobileE164 } from "../domain/phone";
import { ClinicDate } from "../domain/schedule";
import { ADDITIONAL_CONTACT_MAX, CORRECTION_NOTE_MAX, SEARCH_MAX } from "../limits";
import { CursorQuery, cursorPage } from "../pagination";
import { NextFollowUp } from "./follow-ups";

const AgeYears = z.number().int().min(0).max(120);
const AdditionalContact = text(ADDITIONAL_CONTACT_MAX);
/** Not before 1900. "Not in the future" needs the clinic's date, so the API checks it. */
const Dob = ClinicDate.refine((d) => d >= "1900-01-01", { message: "invalid_date" });

/** `ageYears` is the age today, worked out by the API from the date of birth or the recorded age. */
export const PatientSummary = z.object({
  id: z.uuid(),
  patientNumber: z.number().int(),
  fullName: z.string(),
  ageYears: z.number().int().optional(),
  gender: Gender.optional(),
  mobileE164: MobileE164.optional(),
  registeredAt: Instant,
});
export type PatientSummary = z.infer<typeof PatientSummary>;

/** The newest visit in which a doctor saw the patient. */
export const LastVisit = z.object({
  visitId: z.uuid(),
  clinicDate: ClinicDate,
  doctorName: z.string().optional(),
});
export type LastVisit = z.infer<typeof LastVisit>;

/** A row of a patient list. Without `lastVisit`, no doctor has seen the patient yet. */
export const PatientListItem = PatientSummary.extend({
  lastVisit: LastVisit.optional(),
  /** The active follow-up that is due first. */
  followUp: NextFollowUp.optional(),
});
export type PatientListItem = z.infer<typeof PatientListItem>;

/** A search carries names and mobiles, so it is a POST body, never a query string (API-PHI-1). */
export const SearchPatientsRequest = z.strictObject({
  ...CursorQuery.shape,
  query: z.string().trim().max(SEARCH_MAX).optional(),
  /** Only patients with a follow-up that is due or overdue. */
  followUpDue: z.literal(true).optional(),
});
export type SearchPatientsRequest = z.infer<typeof SearchPatientsRequest>;

/** `suggestions` ("did you mean"): similar names, only when a search by name found nobody. */
export const PatientListResponse = cursorPage(PatientListItem).extend({
  suggestions: z.array(PatientListItem).optional(),
});
export type PatientListResponse = z.infer<typeof PatientListResponse>;

/** The patients the signed-in doctor saw last, newest first. */
export const RecentlySeenResponse = z.object({ items: z.array(PatientListItem) });
export type RecentlySeenResponse = z.infer<typeof RecentlySeenResponse>;

export const PatientCountResponse = z.object({ count: z.number().int().min(0) });
export type PatientCountResponse = z.infer<typeof PatientCountResponse>;

export const PatientCorrection = z.object({
  id: z.uuid(),
  patientId: z.uuid(),
  note: z.string(),
  status: CorrectionStatus,
  suggestedBy: z.string(),
  suggestedAt: Instant,
});
export type PatientCorrection = z.infer<typeof PatientCorrection>;

export const PatientDetail = PatientSummary.extend({
  dob: ClinicDate.optional(),
  additionalContact: z.string().optional(),
  /** The name of the person who registered the patient. */
  registeredBy: z.string(),
  openCorrections: z.array(PatientCorrection),
  version: Version,
});
export type PatientDetail = z.infer<typeof PatientDetail>;

/** Why an existing patient may be the same person. Families share a mobile, so this is shown. */
export const DuplicateReason = z.enum(["mobile", "name"]);
export type DuplicateReason = z.infer<typeof DuplicateReason>;

/**
 * `likelySame`: the same mobile and a similar name, with no conflicting age or gender. The form asks
 * for a deliberate "different person" first; any other match is only a hint.
 */
export const PatientMatch = PatientSummary.extend({
  reasons: z.array(DuplicateReason),
  likelySame: z.boolean(),
});
export type PatientMatch = z.infer<typeof PatientMatch>;

export const FindDuplicatesRequest = z.strictObject({
  fullName: FullName.optional(),
  mobileE164: MobileE164.optional(),
  dob: Dob.optional(),
  ageYears: AgeYears.optional(),
  gender: Gender.optional(),
});
export type FindDuplicatesRequest = z.infer<typeof FindDuplicatesRequest>;

export const FindDuplicatesResponse = z.object({ items: z.array(PatientMatch) });
export type FindDuplicatesResponse = z.infer<typeof FindDuplicatesResponse>;

/** Only the name is required. If both `dob` and `ageYears` are sent, `dob` wins. */
export const CreatePatientRequest = z.strictObject({
  id: z.uuid(),
  fullName: FullName,
  mobileE164: MobileE164.optional(),
  dob: Dob.optional(),
  ageYears: AgeYears.optional(),
  gender: Gender.optional(),
  additionalContact: AdditionalContact.optional(),
  /** The possible duplicates that were shown. A match missing here is 409 `possible_duplicate`. */
  acknowledgedDuplicateIds: z.array(z.uuid()).max(50).optional(),
});
export type CreatePatientRequest = z.infer<typeof CreatePatientRequest>;

/** Omitted = unchanged; `null` clears (API-FIELD-1). Setting `dob` or `ageYears` clears the other. */
export const UpdatePatientRequest = z
  .strictObject({
    expectedVersion: Version,
    fullName: FullName.optional(),
    mobileE164: MobileE164.nullable().optional(),
    dob: Dob.nullable().optional(),
    ageYears: AgeYears.nullable().optional(),
    gender: Gender.nullable().optional(),
    additionalContact: AdditionalContact.nullable().optional(),
  })
  .refine(...NOT_EMPTY);
export type UpdatePatientRequest = z.infer<typeof UpdatePatientRequest>;

export const SuggestCorrectionRequest = z.strictObject({
  id: z.uuid(),
  note: text(CORRECTION_NOTE_MAX),
});
export type SuggestCorrectionRequest = z.infer<typeof SuggestCorrectionRequest>;

export const PatientCorrectionListQuery = CursorQuery;
export type PatientCorrectionListQuery = z.infer<typeof PatientCorrectionListQuery>;

export const PatientCorrectionListResponse = cursorPage(
  PatientCorrection.extend({ patientName: z.string(), patientNumber: z.number().int() }),
);
export type PatientCorrectionListResponse = z.infer<typeof PatientCorrectionListResponse>;
