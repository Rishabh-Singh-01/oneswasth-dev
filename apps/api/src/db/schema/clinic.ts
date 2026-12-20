import { DateExceptionKind, ReminderChannel } from "@oneswasth/shared";
import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { app } from "./app";
import { clinics, users } from "./platform";

const tuple = <T extends string>(options: readonly T[]) => options as [T, ...T[]];
export const reminderChannel = app.enum("reminder_channel", tuple(ReminderChannel.options));
export const dateExceptionKind = app.enum("date_exception_kind", tuple(DateExceptionKind.options));

const ts = (name: string) => timestamp(name, { withTimezone: true });

/** 1:1 with `clinics`. `version` guards the settings; `hours_version` guards the weekly hours. */
export const clinicSettings = app.table("clinic_settings", {
  clinicId: uuid("clinic_id")
    .primaryKey()
    .references(() => clinics.id),
  receptionPhoneE164: text("reception_phone_e164"),
  whatsappNumberE164: text("whatsapp_number_e164"),
  locationUrl: text("location_url"),
  defaultReminderChannel: reminderChannel("default_reminder_channel").notNull().default("whatsapp"),
  version: integer("version").notNull().default(1),
  hoursVersion: integer("hours_version").notNull().default(1),
  updatedBy: uuid("updated_by").references(() => users.id),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/** Weekly opening intervals. A save retires the active rows and inserts new ones (no deletes). */
export const clinicHours = app.table(
  "clinic_hours",
  {
    id: uuid("id").primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    /** ISO weekday, Monday = 1. */
    weekday: smallint("weekday").notNull(),
    opensAt: time("opens_at").notNull(),
    closesAt: time("closes_at").notNull(),
    retiredAt: ts("retired_at"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("clinic_hours_weekday_check", sql`${t.weekday} between 1 and 7`),
    check("clinic_hours_times_check", sql`${t.opensAt} < ${t.closesAt}`),
    index("clinic_hours_active_idx").on(t.clinicId, t.weekday).where(sql`${t.retiredAt} is null`),
  ],
);

/** A holiday (`closed`) or a day with special hours. Cancelled, never deleted. */
export const clinicDateExceptions = app.table(
  "clinic_date_exceptions",
  {
    id: uuid("id").primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    date: date("date", { mode: "string" }).notNull(),
    kind: dateExceptionKind("kind").notNull(),
    opensAt: time("opens_at"),
    closesAt: time("closes_at"),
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
    check(
      "clinic_date_exceptions_times_check",
      sql`(${t.kind} = 'closed' and ${t.opensAt} is null and ${t.closesAt} is null)
        or (${t.kind} = 'modified_hours' and ${t.opensAt} is not null and ${t.closesAt} is not null and ${t.opensAt} < ${t.closesAt})`,
    ),
    check("clinic_date_exceptions_note_check", sql`char_length(${t.note}) <= 200`),
    check(
      "clinic_date_exceptions_cancelled_check",
      sql`(${t.cancelledAt} is null) = (${t.cancelledBy} is null)`,
    ),
    uniqueIndex("clinic_date_exceptions_clinic_id_date_key")
      .on(t.clinicId, t.date)
      .where(sql`${t.cancelledAt} is null`),
    index("clinic_date_exceptions_cursor_idx").on(t.clinicId, t.date, t.id),
  ],
);
