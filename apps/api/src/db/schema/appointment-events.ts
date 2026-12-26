import { boolean, foreignKey, index, timestamp, uuid } from "drizzle-orm/pg-core";
import { app } from "./app";
import { appointmentStatus, appointments } from "./appointments";
import { clinics, users } from "./platform";
import { visits } from "./visits";

export const appointmentEventKind = app.enum("appointment_event_kind", [
  "status",
  "rescheduled",
  "kept",
]);

const ts = (name: string) => timestamp(name, { withTimezone: true });

/**
 * Append-only history of an appointment: its statuses, its moves, and the decisions to keep it. A
 * file of its own because it points to visits, which point to appointments.
 */
export const appointmentEvents = app.table(
  "appointment_events",
  {
    id: uuid("id").primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    appointmentId: uuid("appointment_id").notNull(),
    kind: appointmentEventKind("kind").notNull(),
    fromStatus: appointmentStatus("from_status"),
    toStatus: appointmentStatus("to_status"),
    fromDoctorId: uuid("from_doctor_id"),
    toDoctorId: uuid("to_doctor_id"),
    fromStartsAt: ts("from_starts_at"),
    toStartsAt: ts("to_starts_at"),
    isCorrection: boolean("is_correction").notNull().default(false),
    /** The visit whose arrival, end or correction caused it. */
    causeVisitId: uuid("cause_visit_id"),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id),
    at: ts("at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "appointment_events_appointment_fkey",
      columns: [t.clinicId, t.appointmentId],
      foreignColumns: [appointments.clinicId, appointments.id],
    }),
    foreignKey({
      name: "appointment_events_cause_visit_fkey",
      columns: [t.clinicId, t.causeVisitId],
      foreignColumns: [visits.clinicId, visits.id],
    }),
    index("appointment_events_appointment_idx").on(t.clinicId, t.appointmentId, t.id),
  ],
);
