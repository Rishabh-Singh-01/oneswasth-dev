import { sql } from "drizzle-orm";
import { check, foreignKey, integer, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { app } from "./app";
import { clinics } from "./platform";
import { doctorProfiles } from "./staff";
import { visits } from "./visits";

/**
 * The doctor's notes on a visit, append-only. Entry 1 is the original and every later entry an
 * amendment, so nothing that was written is ever changed or hidden (PROJECT_SUMMARY §4.14).
 */
export const consultationNotes = app.table(
  "consultation_notes",
  {
    id: uuid("id").primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    visitId: uuid("visit_id").notNull(),
    /** The author. The visit's doctor may be someone else by now. */
    doctorId: uuid("doctor_id").notNull(),
    entryNumber: integer("entry_number").notNull(),
    /** Health data: never in audit rows, logs or realtime payloads. */
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "consultation_notes_visit_fkey",
      columns: [t.clinicId, t.visitId],
      foreignColumns: [visits.clinicId, visits.id],
    }),
    foreignKey({
      name: "consultation_notes_doctor_fkey",
      columns: [t.clinicId, t.doctorId],
      foreignColumns: [doctorProfiles.clinicId, doctorProfiles.id],
    }),
    unique("consultation_notes_visit_id_entry_number_key").on(t.clinicId, t.visitId, t.entryNumber),
    check("consultation_notes_entry_number_check", sql`${t.entryNumber} >= 1`),
    check("consultation_notes_body_check", sql`char_length(${t.body}) between 1 and 5000`),
  ],
);
