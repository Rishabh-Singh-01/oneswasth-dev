import { DoctorDateExceptionKind } from "@oneswasth/shared";
import { sql } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  index,
  integer,
  smallint,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { app } from "./app";
import { clinicMemberships, clinics, users } from "./platform";

export const doctorDateExceptionKind = app.enum(
  "doctor_date_exception_kind",
  DoctorDateExceptionKind.options as ["unavailable", "modified_hours"],
);

const ts = (name: string) => timestamp(name, { withTimezone: true });

/**
 * One row per doctor membership; `id` equals the membership id, so a FK to this table proves the
 * row is a doctor. The membership status is the only status (no column here).
 */
export const doctorProfiles = app.table(
  "doctor_profiles",
  {
    id: uuid("id").primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    specialization: text("specialization"),
    registrationNumber: text("registration_number"),
    room: text("room"),
    slotMinutes: smallint("slot_minutes").notNull().default(10),
    version: integer("version").notNull().default(1),
    updatedBy: uuid("updated_by").references(() => users.id),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "doctor_profiles_clinic_id_id_fkey",
      columns: [t.clinicId, t.id],
      foreignColumns: [clinicMemberships.clinicId, clinicMemberships.id],
    }),
    // Target for later composite FKs (visits, appointments, follow-ups).
    unique("doctor_profiles_clinic_id_id_key").on(t.clinicId, t.id),
    check(
      "doctor_profiles_slot_minutes_check",
      sql`${t.slotMinutes} between 5 and 60 and ${t.slotMinutes} % 5 = 0`,
    ),
  ],
);

/** Weekly working intervals of a doctor. A save retires the active rows and inserts new ones. */
export const doctorScheduleBlocks = app.table(
  "doctor_schedule_blocks",
  {
    id: uuid("id").primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    doctorId: uuid("doctor_id").notNull(),
    /** ISO weekday, Monday = 1. */
    weekday: smallint("weekday").notNull(),
    startsAt: time("starts_at").notNull(),
    endsAt: time("ends_at").notNull(),
    retiredAt: ts("retired_at"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "doctor_schedule_blocks_doctor_fkey",
      columns: [t.clinicId, t.doctorId],
      foreignColumns: [doctorProfiles.clinicId, doctorProfiles.id],
    }),
    check("doctor_schedule_blocks_weekday_check", sql`${t.weekday} between 1 and 7`),
    check("doctor_schedule_blocks_times_check", sql`${t.startsAt} < ${t.endsAt}`),
    index("doctor_schedule_blocks_active_idx")
      .on(t.clinicId, t.doctorId, t.weekday)
      .where(sql`${t.retiredAt} is null`),
  ],
);

/** A doctor's day of leave (`unavailable`), or a day with other hours. Cancelled, never deleted. */
export const doctorDateExceptions = app.table(
  "doctor_date_exceptions",
  {
    id: uuid("id").primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    doctorId: uuid("doctor_id").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    kind: doctorDateExceptionKind("kind").notNull(),
    startsAt: time("starts_at"),
    endsAt: time("ends_at"),
    note: text("note"),
    cancelledAt: ts("cancelled_at"),
    cancelledBy: uuid("cancelled_by").references(() => users.id),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "doctor_date_exceptions_doctor_fkey",
      columns: [t.clinicId, t.doctorId],
      foreignColumns: [doctorProfiles.clinicId, doctorProfiles.id],
    }),
    check(
      "doctor_date_exceptions_times_check",
      sql`(${t.kind} = 'unavailable' and ${t.startsAt} is null and ${t.endsAt} is null)
        or (${t.kind} = 'modified_hours' and ${t.startsAt} is not null and ${t.endsAt} is not null and ${t.startsAt} < ${t.endsAt})`,
    ),
    check("doctor_date_exceptions_note_check", sql`char_length(${t.note}) <= 200`),
    check(
      "doctor_date_exceptions_cancelled_check",
      sql`(${t.cancelledAt} is null) = (${t.cancelledBy} is null)`,
    ),
    uniqueIndex("doctor_date_exceptions_doctor_id_date_key")
      .on(t.clinicId, t.doctorId, t.date)
      .where(sql`${t.cancelledAt} is null`),
    index("doctor_date_exceptions_cursor_idx").on(t.clinicId, t.doctorId, t.date, t.id),
  ],
);
