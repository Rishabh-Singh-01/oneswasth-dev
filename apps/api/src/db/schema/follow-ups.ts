import { CallOutcome, FollowUpEventKind, FollowUpStatus } from "@oneswasth/shared";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { app } from "./app";
import { appointments } from "./appointments";
import { reminderChannel } from "./clinic";
import { patients } from "./patients";
import { clinics, users } from "./platform";
import { doctorProfiles } from "./staff";
import { visits } from "./visits";

const tuple = <T extends string>(options: readonly T[]) => options as [T, ...T[]];
export const followUpStatus = app.enum("follow_up_status", tuple(FollowUpStatus.options));
export const followUpEventKind = app.enum("follow_up_event_kind", tuple(FollowUpEventKind.options));
export const callOutcome = app.enum("call_outcome", tuple(CallOutcome.options));

const ts = (name: string) => timestamp(name, { withTimezone: true });
const clinicId = () =>
  uuid("clinic_id")
    .notNull()
    .references(() => clinics.id);

/** A reminder that a patient should come back. It holds no slot (PROJECT_SUMMARY §4.11). */
export const followUps = app.table(
  "follow_ups",
  {
    id: uuid("id").primaryKey(),
    clinicId: clinicId(),
    patientId: uuid("patient_id").notNull(),
    /** The visit it was created in. */
    sourceVisitId: uuid("source_visit_id"),
    /** Null: nobody has taken it. */
    assignedDoctorId: uuid("assigned_doctor_id"),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    /** Health data: never in audit rows or logs. */
    instructions: text("instructions"),
    reminderChannel: reminderChannel("reminder_channel").notNull(),
    status: followUpStatus("status").notNull().default("active"),
    /** Booked from it. A cancelled or missed appointment no longer counts and is replaced. */
    appointmentId: uuid("appointment_id"),
    /** The visit the patient came back with. A cancelled one no longer counts. */
    resultingVisitId: uuid("resulting_visit_id"),
    completedAt: ts("completed_at"),
    /** Its visit completed it, so correcting the visit makes it active again. */
    completedByVisit: boolean("completed_by_visit").notNull().default(false),
    cancelledAt: ts("cancelled_at"),
    cancelReason: text("cancel_reason"),
    version: integer("version").notNull().default(1),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    updatedBy: uuid("updated_by").references(() => users.id),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "follow_ups_patient_fkey",
      columns: [t.clinicId, t.patientId],
      foreignColumns: [patients.clinicId, patients.id],
    }),
    // With the patient in the key, a link to someone else's visit or appointment is impossible.
    foreignKey({
      name: "follow_ups_source_visit_fkey",
      columns: [t.clinicId, t.sourceVisitId, t.patientId],
      foreignColumns: [visits.clinicId, visits.id, visits.patientId],
    }),
    foreignKey({
      name: "follow_ups_resulting_visit_fkey",
      columns: [t.clinicId, t.resultingVisitId, t.patientId],
      foreignColumns: [visits.clinicId, visits.id, visits.patientId],
    }),
    foreignKey({
      name: "follow_ups_appointment_fkey",
      columns: [t.clinicId, t.appointmentId, t.patientId],
      foreignColumns: [appointments.clinicId, appointments.id, appointments.patientId],
    }),
    foreignKey({
      name: "follow_ups_assigned_doctor_fkey",
      columns: [t.clinicId, t.assignedDoctorId],
      foreignColumns: [doctorProfiles.clinicId, doctorProfiles.id],
    }),
    // Target of the composite FK of its events.
    unique("follow_ups_clinic_id_id_key").on(t.clinicId, t.id),
    index("follow_ups_active_due_idx")
      .on(t.clinicId, t.dueDate, t.id)
      .where(sql`${t.status} = 'active'`),
    index("follow_ups_active_doctor_idx")
      .on(t.clinicId, t.assignedDoctorId, t.dueDate, t.id)
      .where(sql`${t.status} = 'active'`),
    index("follow_ups_closed_idx")
      .on(t.clinicId, t.status, t.updatedAt, t.id)
      .where(sql`${t.status} <> 'active'`),
    index("follow_ups_patient_idx").on(t.clinicId, t.patientId, t.dueDate),
    index("follow_ups_source_visit_idx")
      .on(t.clinicId, t.sourceVisitId)
      .where(sql`${t.sourceVisitId} is not null`),
    index("follow_ups_resulting_visit_idx")
      .on(t.clinicId, t.resultingVisitId)
      .where(sql`${t.resultingVisitId} is not null`),
    index("follow_ups_appointment_idx")
      .on(t.clinicId, t.appointmentId)
      .where(sql`${t.appointmentId} is not null`),
    check(
      "follow_ups_status_check",
      sql`(${t.status} = 'completed') = (${t.completedAt} is not null)
        and (${t.status} = 'cancelled') = (${t.cancelledAt} is not null)
        and (${t.cancelReason} is null or ${t.status} = 'cancelled')`,
    ),
    check(
      "follow_ups_completed_by_visit_check",
      sql`not ${t.completedByVisit} or (${t.status} = 'completed' and ${t.resultingVisitId} is not null)`,
    ),
    check("follow_ups_instructions_check", sql`char_length(${t.instructions}) between 1 and 500`),
    check("follow_ups_cancel_reason_check", sql`char_length(${t.cancelReason}) between 1 and 200`),
  ],
);

/** Append-only history of a follow-up, its phone calls included. Never the instructions. */
export const followUpEvents = app.table(
  "follow_up_events",
  {
    id: uuid("id").primaryKey(),
    clinicId: clinicId(),
    followUpId: uuid("follow_up_id").notNull(),
    kind: followUpEventKind("kind").notNull(),
    fromStatus: followUpStatus("from_status"),
    toStatus: followUpStatus("to_status"),
    /** The due date and doctor from then on, on creation and when they changed. */
    dueDate: date("due_date", { mode: "string" }),
    assignedDoctorId: uuid("assigned_doctor_id"),
    /** What it was tied to, or the visit whose status caused the change. */
    visitId: uuid("visit_id"),
    appointmentId: uuid("appointment_id"),
    callOutcome: callOutcome("call_outcome"),
    isCorrection: boolean("is_correction").notNull().default(false),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id),
    at: ts("at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "follow_up_events_follow_up_fkey",
      columns: [t.clinicId, t.followUpId],
      foreignColumns: [followUps.clinicId, followUps.id],
    }),
    foreignKey({
      name: "follow_up_events_doctor_fkey",
      columns: [t.clinicId, t.assignedDoctorId],
      foreignColumns: [doctorProfiles.clinicId, doctorProfiles.id],
    }),
    foreignKey({
      name: "follow_up_events_visit_fkey",
      columns: [t.clinicId, t.visitId],
      foreignColumns: [visits.clinicId, visits.id],
    }),
    foreignKey({
      name: "follow_up_events_appointment_fkey",
      columns: [t.clinicId, t.appointmentId],
      foreignColumns: [appointments.clinicId, appointments.id],
    }),
    index("follow_up_events_follow_up_idx").on(t.clinicId, t.followUpId, t.id),
    check(
      "follow_up_events_kind_check",
      sql`(${t.kind} = 'status') = (${t.toStatus} is not null)
        and (${t.kind} = 'call') = (${t.callOutcome} is not null)`,
    ),
  ],
);
