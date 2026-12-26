import type { AttentionReason } from "@oneswasth/shared";
import { and, asc, eq, gt, inArray, lt, ne, sql } from "drizzle-orm";
import {
  appointmentEvents,
  appointments,
  clinicMemberships,
  clinics,
  doctorProfiles,
  patients,
  users,
} from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";

export type AppointmentRow = typeof appointments.$inferSelect;
export type AppointmentFields = Partial<typeof appointments.$inferInsert>;

/** Minutes since midnight at the clinic, for the time arithmetic in `calendar.slots.ts`. */
const startMinute = sql<number>`(extract(epoch from (${appointments.startsAt} at time zone
  (select ${clinics.timezone} from ${clinics} where ${clinics.id} = ${appointments.clinicId}))::time) / 60)::int`;

// ---- locks (order: `calendar.locks.ts`) --------------------------------------------------------------

export const lockClinicShared = (tx: Tx, clinicId: string) =>
  tx
    .select({ id: clinics.id })
    .from(clinics)
    .where(eq(clinics.id, clinicId))
    .for("share")
    .then(firstRow);

export const lockClinicKey = (tx: Tx, clinicId: string) =>
  tx
    .select({ id: clinics.id })
    .from(clinics)
    .where(eq(clinics.id, clinicId))
    .for("key share")
    .then(firstRow);

export const lockDoctorProfile = (tx: Tx, clinicId: string, doctorId: string) =>
  tx
    .select({ id: doctorProfiles.id })
    .from(doctorProfiles)
    .where(and(eq(doctorProfiles.clinicId, clinicId), eq(doctorProfiles.id, doctorId)))
    .for("no key update")
    .then(firstRow);

export const lockAppointmentRow = (tx: Tx, clinicId: string, appointmentId: string) =>
  tx
    .select()
    .from(appointments)
    .where(and(eq(appointments.clinicId, clinicId), eq(appointments.id, appointmentId)))
    .for("update")
    .then(firstRow);

type FlagScope = { doctorId?: string | undefined; date?: string | undefined };

/** The expected patients from now on, row-locked in id order. */
export const lockComing = (tx: Tx, clinicId: string, { doctorId, date }: FlagScope) =>
  tx
    .select({
      id: appointments.id,
      doctorId: appointments.doctorId,
      clinicDate: appointments.clinicDate,
      startMinute,
      slotMinutes: appointments.slotMinutes,
      attentionReason: appointments.attentionReason,
      keptReason: appointments.keptReason,
    })
    .from(appointments)
    .where(
      and(
        eq(appointments.clinicId, clinicId),
        eq(appointments.status, "scheduled"),
        gt(appointments.startsAt, sql`now()`),
        doctorId ? eq(appointments.doctorId, doctorId) : undefined,
        date ? eq(appointments.clinicDate, date) : undefined,
      ),
    )
    .orderBy(asc(appointments.id))
    .for("update");

// ---- reading -----------------------------------------------------------------------------------------

/** The times of a doctor's day that are taken, without the appointment being moved. */
export const selectTaken = (
  tx: Tx,
  clinicId: string,
  day: { doctorId: string; date: string; exceptId?: string | undefined },
) =>
  tx
    .select({ startMinute, slotMinutes: appointments.slotMinutes })
    .from(appointments)
    .where(
      and(
        eq(appointments.clinicId, clinicId),
        eq(appointments.doctorId, day.doctorId),
        eq(appointments.clinicDate, day.date),
        inArray(appointments.status, ["scheduled", "arrived"]),
        day.exceptId ? ne(appointments.id, day.exceptId) : undefined,
      ),
    );

const doctorOfAppointment = and(
  eq(clinicMemberships.clinicId, appointments.clinicId),
  eq(clinicMemberships.id, appointments.doctorId),
);

/** Still Scheduled on a clinic day, by time. */
export const selectExpected = (tx: Tx, clinicId: string, date: string) =>
  tx
    .select({
      id: appointments.id,
      patientId: appointments.patientId,
      doctorId: appointments.doctorId,
      doctorName: users.fullName,
      startsAt: appointments.startsAt,
      version: appointments.version,
    })
    .from(appointments)
    .innerJoin(clinicMemberships, doctorOfAppointment)
    .innerJoin(users, eq(users.id, clinicMemberships.userId))
    .where(
      and(
        eq(appointments.clinicId, clinicId),
        eq(appointments.clinicDate, date),
        eq(appointments.status, "scheduled"),
      ),
    )
    .orderBy(asc(appointments.startsAt), asc(appointments.id));

/** A doctor's next expected patient on a clinic day. */
export const selectNext = (tx: Tx, clinicId: string, doctorId: string, date: string) =>
  tx
    .select({ startsAt: appointments.startsAt, patientName: patients.fullName })
    .from(appointments)
    .innerJoin(
      patients,
      and(eq(patients.clinicId, appointments.clinicId), eq(patients.id, appointments.patientId)),
    )
    .where(
      and(
        eq(appointments.clinicId, clinicId),
        eq(appointments.doctorId, doctorId),
        eq(appointments.clinicDate, date),
        eq(appointments.status, "scheduled"),
        gt(appointments.startsAt, sql`now()`),
      ),
    )
    .orderBy(asc(appointments.startsAt))
    .limit(1)
    .then(firstRow);

/** A doctor's expected patients from now on, or only within the next `days`. */
export const countComing = (tx: Tx, clinicId: string, doctorId: string, days?: number) =>
  tx
    .select({ n: sql<number>`count(*)::int` })
    .from(appointments)
    .where(
      and(
        eq(appointments.clinicId, clinicId),
        eq(appointments.doctorId, doctorId),
        eq(appointments.status, "scheduled"),
        gt(appointments.startsAt, sql`now()`),
        days === undefined
          ? undefined
          : lt(appointments.startsAt, sql`now() + make_interval(days => ${days})`),
      ),
    )
    .then((rows) => rows[0]?.n ?? 0);

// ---- writing -----------------------------------------------------------------------------------------

/** Changes an appointment and bumps its version. */
export const updateAppointment = (
  tx: Tx,
  appointment: Pick<AppointmentRow, "id" | "clinicId">,
  userId: string,
  set: AppointmentFields,
) =>
  tx
    .update(appointments)
    .set({
      ...set,
      version: sql`${appointments.version} + 1`,
      updatedBy: userId,
      updatedAt: new Date(),
    })
    .where(
      and(eq(appointments.clinicId, appointment.clinicId), eq(appointments.id, appointment.id)),
    );

/** The same flag for many appointments. `updated_by` stays: nobody edited them. */
export const updateFlags = (
  tx: Tx,
  clinicId: string,
  ids: string[],
  set: { attentionReason: AttentionReason | null; keptReason: AttentionReason | null },
) =>
  tx
    .update(appointments)
    .set({ ...set, version: sql`${appointments.version} + 1`, updatedAt: new Date() })
    .where(and(eq(appointments.clinicId, clinicId), inArray(appointments.id, ids)));

export const insertEvent = (tx: Tx, row: typeof appointmentEvents.$inferInsert) =>
  tx.insert(appointmentEvents).values(row);
