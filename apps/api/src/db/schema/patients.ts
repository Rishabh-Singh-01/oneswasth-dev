import { CorrectionStatus, Gender } from "@oneswasth/shared";
import { sql } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  index,
  integer,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { app } from "./app";
import { clinics, users } from "./platform";

const tuple = <T extends string>(options: readonly T[]) => options as [T, ...T[]];
export const gender = app.enum("gender", tuple(Gender.options));
export const correctionStatus = app.enum("correction_status", tuple(CorrectionStatus.options));

const ts = (name: string) => timestamp(name, { withTimezone: true });

/** A person registered at one clinic. The mobile is not unique: families share one. */
export const patients = app.table(
  "patients",
  {
    id: uuid("id").primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    /** Per clinic, from `patient_counters`; shown as `PAT-1042`. */
    patientNumber: integer("patient_number").notNull(),
    fullName: text("full_name").notNull(),
    /** `normalizeName(full_name)`, kept by the service; what search and the duplicate check read. */
    nameSearch: text("name_search").notNull(),
    dob: date("dob", { mode: "string" }),
    /** The age as told, and the clinic day it was told; the age today is derived (`ageOn`). */
    ageYears: smallint("age_years"),
    ageRecordedOn: date("age_recorded_on", { mode: "string" }),
    gender: gender("gender"),
    mobileE164: text("mobile_e164"),
    additionalContact: text("additional_contact"),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    updatedBy: uuid("updated_by").references(() => users.id),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    // Target for later composite FKs (visits, appointments, follow-ups, documents).
    unique("patients_clinic_id_id_key").on(t.clinicId, t.id),
    // Also the list's sort and keyset index. Under forced RLS, LIKE cannot use a trigram index
    // (it is not leakproof), so search filters one clinic's rows in this order.
    unique("patients_clinic_id_patient_number_key").on(t.clinicId, t.patientNumber),
    index("patients_clinic_id_mobile_e164_idx").on(t.clinicId, t.mobileE164),
    check("patients_mobile_e164_check", sql`${t.mobileE164} ~ '^\\+91[6-9][0-9]{9}$'`),
    check("patients_age_years_check", sql`${t.ageYears} between 0 and 120`),
    check("patients_dob_or_age_check", sql`${t.dob} is null or ${t.ageYears} is null`),
    check(
      "patients_age_recorded_on_check",
      sql`(${t.ageYears} is null) = (${t.ageRecordedOn} is null)`,
    ),
    check(
      "patients_additional_contact_check",
      sql`char_length(${t.additionalContact}) between 1 and 300`,
    ),
  ],
);

/** The last patient number given out per clinic. Its row lock serialises registrations. */
export const patientCounters = app.table("patient_counters", {
  clinicId: uuid("clinic_id")
    .primaryKey()
    .references(() => clinics.id),
  lastNumber: integer("last_number").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/** A doctor's free-text note about a wrong detail. Resolving it never changes the patient. */
export const patientCorrectionSuggestions = app.table(
  "patient_correction_suggestions",
  {
    id: uuid("id").primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    patientId: uuid("patient_id").notNull(),
    note: text("note").notNull(),
    status: correctionStatus("status").notNull().default("open"),
    suggestedBy: uuid("suggested_by")
      .notNull()
      .references(() => users.id),
    resolvedBy: uuid("resolved_by").references(() => users.id),
    resolvedAt: ts("resolved_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "patient_correction_suggestions_patient_fkey",
      columns: [t.clinicId, t.patientId],
      foreignColumns: [patients.clinicId, patients.id],
    }),
    check(
      "patient_correction_suggestions_note_check",
      sql`char_length(${t.note}) between 1 and 500`,
    ),
    check(
      "patient_correction_suggestions_resolved_check",
      sql`(${t.status} = 'open' and ${t.resolvedBy} is null and ${t.resolvedAt} is null)
        or (${t.status} <> 'open' and ${t.resolvedBy} is not null and ${t.resolvedAt} is not null)`,
    ),
    index("patient_correction_suggestions_open_idx")
      .on(t.clinicId, t.id)
      .where(sql`${t.status} = 'open'`),
    index("patient_correction_suggestions_patient_idx").on(t.clinicId, t.patientId),
  ],
);
