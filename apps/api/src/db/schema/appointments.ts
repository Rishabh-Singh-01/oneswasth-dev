import { AppointmentStatus, AttentionReason } from "@oneswasth/shared";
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
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { app } from "./app";
import { patients } from "./patients";
import { clinics, users } from "./platform";
import { doctorProfiles } from "./staff";

const tuple = <T extends string>(options: readonly T[]) => options as [T, ...T[]];
export const appointmentStatus = app.enum("appointment_status", tuple(AppointmentStatus.options));
export const attentionReason = app.enum("attention_reason", tuple(AttentionReason.options));

const ts = (name: string) => timestamp(name, { withTimezone: true });

/** An expected arrival, never a queue entry (PROJECT_SUMMARY §4.1). */
export const appointments = app.table(
  "appointments",
  {
    id: uuid("id").primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    patientId: uuid("patient_id").notNull(),
    doctorId: uuid("doctor_id").notNull(),
    startsAt: ts("starts_at").notNull(),
    /** Its own length: a new slot length of the doctor does not change old bookings. */
    slotMinutes: smallint("slot_minutes").notNull(),
    /** The clinic day of `starts_at`. */
    clinicDate: date("clinic_date", { mode: "string" }).notNull(),
    /** Health data: never in audit rows or logs. */
    reason: text("reason"),
    status: appointmentStatus("status").notNull().default("scheduled"),
    arrivedAt: ts("arrived_at"),
    completedAt: ts("completed_at"),
    cancelledAt: ts("cancelled_at"),
    /** The status before cancelling. */
    cancelledFrom: appointmentStatus("cancelled_from"),
    cancelReason: text("cancel_reason"),
    noShowAt: ts("no_show_at"),
    /** Why it needs a decision; only while scheduled. */
    attentionReason: attentionReason("attention_reason"),
    /** The reason reception chose to keep it despite; that one does not flag it again. */
    keptReason: attentionReason("kept_reason"),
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
      name: "appointments_patient_fkey",
      columns: [t.clinicId, t.patientId],
      foreignColumns: [patients.clinicId, patients.id],
    }),
    foreignKey({
      name: "appointments_doctor_fkey",
      columns: [t.clinicId, t.doctorId],
      foreignColumns: [doctorProfiles.clinicId, doctorProfiles.id],
    }),
    // Target of the composite FKs of visits and events.
    unique("appointments_clinic_id_id_key").on(t.clinicId, t.id),
    // Target of the FK of follow-ups, which must stay with one patient.
    unique("appointments_clinic_id_id_patient_id_key").on(t.clinicId, t.id, t.patientId),
    // The backstop of the overlap check, which the API makes under the doctor's row lock.
    uniqueIndex("appointments_doctor_id_starts_at_key")
      .on(t.doctorId, t.startsAt)
      .where(sql`${t.status} in ('scheduled', 'arrived')`),
    index("appointments_clinic_id_clinic_date_idx").on(t.clinicId, t.clinicDate, t.startsAt),
    index("appointments_doctor_id_starts_at_idx").on(t.clinicId, t.doctorId, t.startsAt, t.id),
    index("appointments_scheduled_idx")
      .on(t.clinicId, t.startsAt)
      .where(sql`${t.status} = 'scheduled'`),
    check(
      "appointments_slot_minutes_check",
      sql`${t.slotMinutes} between 5 and 60 and ${t.slotMinutes} % 5 = 0`,
    ),
    check(
      "appointments_status_check",
      sql`(${t.arrivedAt} is not null) = (${t.status} in ('arrived', 'completed') or coalesce(${t.cancelledFrom} = 'arrived', false))
        and (${t.completedAt} is not null) = (${t.status} = 'completed')
        and (${t.cancelledAt} is not null) = (${t.status} = 'cancelled')
        and (${t.cancelledFrom} is not null) = (${t.status} = 'cancelled')
        and (${t.noShowAt} is not null) = (${t.status} = 'no_show')`,
    ),
    check(
      "appointments_attention_check",
      sql`${t.attentionReason} is null or ${t.status} = 'scheduled'`,
    ),
    check("appointments_reason_check", sql`char_length(${t.reason}) between 1 and 200`),
    check(
      "appointments_cancel_reason_check",
      sql`char_length(${t.cancelReason}) between 1 and 200`,
    ),
  ],
);
