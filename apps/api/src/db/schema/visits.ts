import { Availability, VisitStatus, VisitType } from "@oneswasth/shared";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { app } from "./app";
import { appointments } from "./appointments";
import { patients } from "./patients";
import { clinics, users } from "./platform";
import { doctorProfiles } from "./staff";

const tuple = <T extends string>(options: readonly T[]) => options as [T, ...T[]];
export const visitStatus = app.enum("visit_status", tuple(VisitStatus.options));
export const visitType = app.enum("visit_type", tuple(VisitType.options));
export const visitQueueEventKind = app.enum("visit_queue_event_kind", ["reorder", "reassign"]);
export const availability = app.enum("availability", tuple(Availability.options));

const ts = (name: string) => timestamp(name, { withTimezone: true });
const clinicId = () =>
  uuid("clinic_id")
    .notNull()
    .references(() => clinics.id);

/**
 * The last visit number given out per clinic. Its row lock is the first one taken by every command
 * that adds a patient to the day, and by closing or reopening it, so the two cannot interleave.
 */
export const visitCounters = app.table("visit_counters", {
  clinicId: uuid("clinic_id")
    .primaryKey()
    .references(() => clinics.id),
  lastNumber: integer("last_number").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/** One doctor's queue on one clinic day. Every queue change locks this row (`FOR UPDATE`). */
export const doctorQueueDays = app.table(
  "doctor_queue_days",
  {
    id: uuid("id").primaryKey(),
    clinicId: clinicId(),
    doctorId: uuid("doctor_id").notNull(),
    clinicDate: date("clinic_date", { mode: "string" }).notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "doctor_queue_days_doctor_fkey",
      columns: [t.clinicId, t.doctorId],
      foreignColumns: [doctorProfiles.clinicId, doctorProfiles.id],
    }),
    unique("doctor_queue_days_doctor_id_clinic_date_key").on(t.doctorId, t.clinicDate),
    // Target of the visits FK: a visit's doctor is always the doctor of its queue.
    unique("doctor_queue_days_clinic_id_id_doctor_id_key").on(t.clinicId, t.id, t.doctorId),
  ],
);

export const visits = app.table(
  "visits",
  {
    id: uuid("id").primaryKey(),
    clinicId: clinicId(),
    /** Per clinic, from `visit_counters`; shown as `VIS-1042`. */
    visitNumber: integer("visit_number").notNull(),
    patientId: uuid("patient_id").notNull(),
    /** Null only while `registered`, or cancelled from there. */
    doctorId: uuid("doctor_id"),
    queueDayId: uuid("queue_day_id"),
    /** The appointment the patient came for; set exactly for the visit type `appointment`. */
    appointmentId: uuid("appointment_id"),
    visitType: visitType("visit_type").notNull(),
    status: visitStatus("status").notNull(),
    /** Order in the queue, set while `waiting`. Never shown: gaps and negatives are normal. */
    position: integer("position"),
    clinicDate: date("clinic_date", { mode: "string" }).notNull(),
    /** Health data: never in audit rows or logs. */
    reason: text("reason"),
    registeredAt: ts("registered_at").notNull(),
    waitingAt: ts("waiting_at"),
    consultingAt: ts("consulting_at"),
    completedAt: ts("completed_at"),
    cancelledAt: ts("cancelled_at"),
    /** The status before cancelling; a correction can bring it back. */
    cancelledFrom: visitStatus("cancelled_from"),
    cancelReason: text("cancel_reason"),
    /** The visit completed automatically when this one started; set only while `consulting`. */
    replacedVisitId: uuid("replaced_visit_id"),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    updatedBy: uuid("updated_by").references(() => users.id),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  // biome-ignore lint/complexity/noExcessiveLinesPerFunction: GEN-FN-1 — declarative list of keys and checks
  (t) => [
    foreignKey({
      name: "visits_patient_fkey",
      columns: [t.clinicId, t.patientId],
      foreignColumns: [patients.clinicId, patients.id],
    }),
    foreignKey({
      name: "visits_doctor_fkey",
      columns: [t.clinicId, t.doctorId],
      foreignColumns: [doctorProfiles.clinicId, doctorProfiles.id],
    }),
    foreignKey({
      name: "visits_queue_day_fkey",
      columns: [t.clinicId, t.queueDayId, t.doctorId],
      foreignColumns: [doctorQueueDays.clinicId, doctorQueueDays.id, doctorQueueDays.doctorId],
    }),
    foreignKey({
      name: "visits_appointment_fkey",
      columns: [t.clinicId, t.appointmentId],
      foreignColumns: [appointments.clinicId, appointments.id],
    }),
    foreignKey({
      name: "visits_replaced_visit_fkey",
      columns: [t.clinicId, t.replacedVisitId],
      foreignColumns: [t.clinicId, t.id],
    }),
    // Target for later composite FKs (events, documents, follow-ups).
    unique("visits_clinic_id_id_key").on(t.clinicId, t.id),
    // Target of the FKs that must stay with one patient (documents, follow-ups).
    unique("visits_clinic_id_id_patient_id_key").on(t.clinicId, t.id, t.patientId),
    unique("visits_clinic_id_visit_number_key").on(t.clinicId, t.visitNumber),
    // One active visit per patient per clinic (PROJECT_SUMMARY §4.4).
    uniqueIndex("visits_one_active_per_patient")
      .on(t.clinicId, t.patientId)
      .where(sql`${t.status} in ('waiting', 'consulting')`),
    // An appointment gives at most one live visit; an undone arrival can be confirmed again.
    uniqueIndex("visits_one_live_per_appointment")
      .on(t.appointmentId)
      .where(sql`${t.status} <> 'cancelled'`),
    index("visits_appointment_id_idx")
      .on(t.clinicId, t.appointmentId)
      .where(sql`${t.appointmentId} is not null`),
    // Per queue day: yesterday's unfinished consultation must not block or be completed by today's.
    uniqueIndex("visits_one_consulting_per_queue_day")
      .on(t.queueDayId)
      .where(sql`${t.status} = 'consulting'`),
    // `visits_waiting_position_excl` (one position per waiting visit, deferrable) is hand-written
    // in the migration: Drizzle has no exclusion constraints.
    index("visits_clinic_id_clinic_date_idx").on(t.clinicId, t.clinicDate),
    index("visits_open_idx")
      .on(t.clinicId, t.clinicDate)
      .where(sql`${t.status} in ('registered', 'waiting', 'consulting')`),
    // A patient's history and last visit; the patients a doctor saw last. Newest first.
    index("visits_patient_id_visit_number_idx").on(t.clinicId, t.patientId, t.visitNumber),
    index("visits_doctor_id_visit_number_idx").on(t.clinicId, t.doctorId, t.visitNumber),
    check(
      "visits_appointment_check",
      sql`(${t.visitType} = 'appointment') = (${t.appointmentId} is not null)`,
    ),
    check("visits_position_check", sql`(${t.status} = 'waiting') = (${t.position} is not null)`),
    check(
      "visits_queue_day_check",
      sql`${t.status} in ('registered', 'cancelled')
        or (${t.doctorId} is not null and ${t.queueDayId} is not null)`,
    ),
    check(
      "visits_cancelled_check",
      sql`(${t.status} = 'cancelled') = (${t.cancelledAt} is not null)
        and (${t.status} = 'cancelled') = (${t.cancelledFrom} is not null)`,
    ),
    check("visits_reason_check", sql`char_length(${t.reason}) between 1 and 200`),
    check("visits_cancel_reason_check", sql`char_length(${t.cancelReason}) between 1 and 200`),
  ],
);

/** Append-only history of every status a visit had. */
export const visitStatusEvents = app.table(
  "visit_status_events",
  {
    id: uuid("id").primaryKey(),
    clinicId: clinicId(),
    visitId: uuid("visit_id").notNull(),
    fromStatus: visitStatus("from_status"),
    toStatus: visitStatus("to_status").notNull(),
    isCorrection: boolean("is_correction").notNull().default(false),
    /** The event a correction undoes. */
    correctsEventId: uuid("corrects_event_id").references((): AnyPgColumn => visitStatusEvents.id),
    /** True for the completion caused by starting the next consultation. */
    isAuto: boolean("is_auto").notNull().default(false),
    /** The start that caused an automatic completion. */
    causeEventId: uuid("cause_event_id").references((): AnyPgColumn => visitStatusEvents.id),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id),
    at: ts("at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "visit_status_events_visit_fkey",
      columns: [t.clinicId, t.visitId],
      foreignColumns: [visits.clinicId, visits.id],
    }),
    index("visit_status_events_visit_idx").on(t.clinicId, t.visitId, t.id),
  ],
);

/** Append-only history of reorders and reassignments. */
export const visitQueueEvents = app.table(
  "visit_queue_events",
  {
    id: uuid("id").primaryKey(),
    clinicId: clinicId(),
    visitId: uuid("visit_id").notNull(),
    kind: visitQueueEventKind("kind").notNull(),
    fromDoctorId: uuid("from_doctor_id").notNull(),
    toDoctorId: uuid("to_doctor_id").notNull(),
    fromPosition: integer("from_position").notNull(),
    toPosition: integer("to_position").notNull(),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id),
    at: ts("at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "visit_queue_events_visit_fkey",
      columns: [t.clinicId, t.visitId],
      foreignColumns: [visits.clinicId, visits.id],
    }),
    index("visit_queue_events_visit_idx").on(t.clinicId, t.visitId, t.id),
  ],
);

/** One row per doctor: the last status set, and the only clinic day it counts for. */
export const doctorAvailability = app.table(
  "doctor_availability",
  {
    doctorId: uuid("doctor_id").primaryKey(),
    clinicId: clinicId(),
    status: availability("status").notNull(),
    clinicDate: date("clinic_date", { mode: "string" }).notNull(),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => users.id),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "doctor_availability_doctor_fkey",
      columns: [t.clinicId, t.doctorId],
      foreignColumns: [doctorProfiles.clinicId, doctorProfiles.id],
    }),
  ],
);

/** Every closing of a clinic day. Reopening ends the row; closing again adds one. */
export const clinicDayClosures = app.table(
  "clinic_day_closures",
  {
    id: uuid("id").primaryKey(),
    clinicId: clinicId(),
    clinicDate: date("clinic_date", { mode: "string" }).notNull(),
    closedBy: uuid("closed_by")
      .notNull()
      .references(() => users.id),
    closedAt: ts("closed_at").notNull().defaultNow(),
    /** Ids by open status at closing time; nothing about the patients. */
    unresolvedSnapshot: jsonb("unresolved_snapshot").$type<UnresolvedSnapshot>().notNull(),
    reopenedBy: uuid("reopened_by").references(() => users.id),
    reopenedAt: ts("reopened_at"),
  },
  (t) => [
    uniqueIndex("clinic_day_closures_one_open")
      .on(t.clinicId, t.clinicDate)
      .where(sql`${t.reopenedAt} is null`),
    check(
      "clinic_day_closures_reopened_check",
      sql`(${t.reopenedAt} is null) = (${t.reopenedBy} is null)`,
    ),
  ],
);

export type UnresolvedSnapshot = Record<"registered" | "waiting" | "consulting", string[]> & {
  /** Appointments still Scheduled; missing in closures from before P6. */
  appointments?: string[];
};
