import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  smallint,
  text,
  time,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { app } from "./app";
import { clinicMemberships, clinics, users } from "./platform";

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
