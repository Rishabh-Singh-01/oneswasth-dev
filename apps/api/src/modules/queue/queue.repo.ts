import type { VisitStatus } from "@oneswasth/shared";
import { and, asc, eq, inArray, lt, ne, type SQL, sql } from "drizzle-orm";
import {
  clinicMemberships,
  doctorAvailability,
  doctorProfiles,
  patients,
  users,
  visitQueueEvents,
  visitStatusEvents,
  visits,
} from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";

export const OPEN: VisitStatus[] = ["registered", "waiting", "consulting"];

const visitColumns = {
  id: visits.id,
  visitNumber: visits.visitNumber,
  visitType: visits.visitType,
  status: visits.status,
  clinicDate: visits.clinicDate,
  doctorId: visits.doctorId,
  doctorName: users.fullName,
  reason: visits.reason,
  registeredAt: visits.registeredAt,
  waitingAt: visits.waitingAt,
  consultingAt: visits.consultingAt,
  completedAt: visits.completedAt,
  cancelledAt: visits.cancelledAt,
  cancelledFrom: visits.cancelledFrom,
  replacedVisitId: visits.replacedVisitId,
  version: visits.version,
  patientId: visits.patientId,
  patientNumber: patients.patientNumber,
  patientName: patients.fullName,
  gender: patients.gender,
  dob: patients.dob,
  ageYears: patients.ageYears,
  ageRecordedOn: patients.ageRecordedOn,
};

/** Visits with their patient and doctor, in queue order, then in the order they were created. */
const selectVisits = (tx: Tx, clinicId: string, where: SQL | undefined) =>
  tx
    .select(visitColumns)
    .from(visits)
    .innerJoin(
      patients,
      and(eq(patients.clinicId, visits.clinicId), eq(patients.id, visits.patientId)),
    )
    .leftJoin(
      clinicMemberships,
      and(
        eq(clinicMemberships.clinicId, visits.clinicId),
        eq(clinicMemberships.id, visits.doctorId),
      ),
    )
    .leftJoin(users, eq(users.id, clinicMemberships.userId))
    .where(and(eq(visits.clinicId, clinicId), where))
    .orderBy(asc(visits.position), asc(visits.visitNumber));

export type VisitView = Awaited<ReturnType<typeof selectVisits>>[number];

export const selectVisitView = (tx: Tx, clinicId: string, visitId: string) =>
  selectVisits(tx, clinicId, eq(visits.id, visitId)).then(firstRow);

const ofDoctor = (doctorId: string | undefined) =>
  doctorId ? eq(visits.doctorId, doctorId) : undefined;

export const selectVisitsOfDay = (tx: Tx, clinicId: string, date: string, doctorId?: string) =>
  selectVisits(tx, clinicId, and(eq(visits.clinicDate, date), ofDoctor(doctorId)));

export const selectOpenVisitsBefore = (tx: Tx, clinicId: string, date: string) =>
  selectVisits(tx, clinicId, and(lt(visits.clinicDate, date), inArray(visits.status, OPEN)));

/** The plain visit row, for commands. */
export const selectVisit = (tx: Tx, clinicId: string, visitId: string) =>
  tx
    .select()
    .from(visits)
    .where(and(eq(visits.clinicId, clinicId), eq(visits.id, visitId)))
    .then(firstRow);

export type VisitRow = typeof visits.$inferSelect;

export const lockVisitRow = (tx: Tx, clinicId: string, visitId: string) =>
  tx
    .select()
    .from(visits)
    .where(and(eq(visits.clinicId, clinicId), eq(visits.id, visitId)))
    .for("update")
    .then(firstRow);

export const selectOpenVisitsOfPatient = (
  tx: Tx,
  clinicId: string,
  patientId: string,
  exceptVisitId: string,
) =>
  tx
    .select()
    .from(visits)
    .where(
      and(
        eq(visits.clinicId, clinicId),
        eq(visits.patientId, patientId),
        inArray(visits.status, OPEN),
        ne(visits.id, exceptVisitId),
      ),
    )
    .orderBy(asc(visits.visitNumber));

export const selectConsulting = (tx: Tx, clinicId: string, queueDayId: string) =>
  tx
    .select()
    .from(visits)
    .where(
      and(
        eq(visits.clinicId, clinicId),
        eq(visits.queueDayId, queueDayId),
        eq(visits.status, "consulting"),
      ),
    )
    .then(firstRow);

/** The waiting visits of a queue in order: only what ordering needs. */
export const selectWaitingOrder = (tx: Tx, clinicId: string, queueDayId: string) =>
  tx
    // The check constraint guarantees a position while waiting.
    .select({ id: visits.id, position: sql<number>`${visits.position}` })
    .from(visits)
    .where(
      and(
        eq(visits.clinicId, clinicId),
        eq(visits.queueDayId, queueDayId),
        eq(visits.status, "waiting"),
      ),
    )
    .orderBy(asc(visits.position));

export const insertVisit = (tx: Tx, row: typeof visits.$inferInsert) =>
  tx
    .insert(visits)
    .values(row)
    .onConflictDoNothing({ target: visits.id })
    .returning()
    .then(firstRow);

/** Changes a visit and bumps its version. */
export const updateVisit = (
  tx: Tx,
  visit: VisitRow,
  userId: string,
  set: Partial<typeof visits.$inferInsert>,
) =>
  tx
    .update(visits)
    .set({
      ...set,
      version: sql`${visits.version} + 1`,
      updatedBy: userId,
      updatedAt: new Date(),
    })
    .where(and(eq(visits.clinicId, visit.clinicId), eq(visits.id, visit.id)));

type Placed = { id: string; position: number };

/** One statement, so the deferrable position constraint sees only the result. */
export const swapPositions = (tx: Tx, clinicId: string, a: Placed, b: Placed) =>
  tx
    .update(visits)
    .set({
      position: sql`case ${visits.id} when ${a.id}::uuid then ${b.position}::int else ${a.position}::int end`,
    })
    .where(and(eq(visits.clinicId, clinicId), inArray(visits.id, [a.id, b.id])));

export const insertStatusEvents = (tx: Tx, rows: (typeof visitStatusEvents.$inferInsert)[]) =>
  tx.insert(visitStatusEvents).values(rows);

export const selectLatestStatusEvent = (tx: Tx, clinicId: string, visitId: string) =>
  tx
    .select()
    .from(visitStatusEvents)
    .where(and(eq(visitStatusEvents.clinicId, clinicId), eq(visitStatusEvents.visitId, visitId)))
    .orderBy(sql`${visitStatusEvents.id} desc`)
    .limit(1)
    .then(firstRow);

export const insertQueueEvent = (tx: Tx, row: typeof visitQueueEvents.$inferInsert) =>
  tx.insert(visitQueueEvents).values(row);

export const selectPatientId = (tx: Tx, clinicId: string, patientId: string) =>
  tx
    .select({ id: patients.id })
    .from(patients)
    .where(and(eq(patients.clinicId, clinicId), eq(patients.id, patientId)))
    .then(firstRow);

const isActiveDoctor = sql<boolean>`${clinicMemberships.status} = 'active' and ${users.status} = 'active'`;

/** Doctors with today's availability; a status set on another day no longer counts. */
export const selectDoctors = (tx: Tx, clinicId: string, today: string, doctorId?: string) =>
  tx
    .select({
      id: doctorProfiles.id,
      fullName: users.fullName,
      specialization: doctorProfiles.specialization,
      room: doctorProfiles.room,
      isActive: isActiveDoctor,
      availability: doctorAvailability.status,
      availabilityAt: doctorAvailability.updatedAt,
    })
    .from(doctorProfiles)
    .innerJoin(
      clinicMemberships,
      and(
        eq(clinicMemberships.clinicId, doctorProfiles.clinicId),
        eq(clinicMemberships.id, doctorProfiles.id),
      ),
    )
    .innerJoin(users, eq(users.id, clinicMemberships.userId))
    .leftJoin(
      doctorAvailability,
      and(
        eq(doctorAvailability.clinicId, doctorProfiles.clinicId),
        eq(doctorAvailability.doctorId, doctorProfiles.id),
        eq(doctorAvailability.clinicDate, today),
      ),
    )
    .where(
      and(
        eq(doctorProfiles.clinicId, clinicId),
        doctorId ? eq(doctorProfiles.id, doctorId) : undefined,
      ),
    )
    .orderBy(asc(users.fullName), asc(doctorProfiles.id));

export type DoctorRow = Awaited<ReturnType<typeof selectDoctors>>[number];

/** The caller's own doctor id (= the id of their active doctor membership). */
export const selectOwnDoctorId = (tx: Tx, clinicId: string, userId: string) =>
  tx
    .select({ id: clinicMemberships.id })
    .from(clinicMemberships)
    .where(
      and(
        eq(clinicMemberships.clinicId, clinicId),
        eq(clinicMemberships.userId, userId),
        eq(clinicMemberships.role, "doctor"),
        eq(clinicMemberships.status, "active"),
      ),
    )
    .then(firstRow);

export const upsertAvailability = (tx: Tx, row: typeof doctorAvailability.$inferInsert) =>
  tx
    .insert(doctorAvailability)
    .values(row)
    .onConflictDoUpdate({ target: doctorAvailability.doctorId, set: row });

/** A doctor's open visits of any day, by status. */
export const countOpenByStatus = (tx: Tx, clinicId: string, doctorId: string) =>
  tx
    .select({ status: visits.status, count: sql<number>`count(*)::int` })
    .from(visits)
    .where(
      and(
        eq(visits.clinicId, clinicId),
        eq(visits.doctorId, doctorId),
        inArray(visits.status, OPEN),
      ),
    )
    .groupBy(visits.status);
