import { OPEN_VISIT_STATUSES } from "@oneswasth/shared";
import { and, asc, eq, inArray, lt, ne, type SQL, sql } from "drizzle-orm";
import { appointments, clinicMemberships, patients, users, visits } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";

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
  appointmentAt: appointments.startsAt,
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
    .leftJoin(
      appointments,
      and(eq(appointments.clinicId, visits.clinicId), eq(appointments.id, visits.appointmentId)),
    )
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
  selectVisits(
    tx,
    clinicId,
    and(lt(visits.clinicDate, date), inArray(visits.status, OPEN_VISIT_STATUSES)),
  );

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
        inArray(visits.status, OPEN_VISIT_STATUSES),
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

export const selectPatientId = (tx: Tx, clinicId: string, patientId: string) =>
  tx
    .select({ id: patients.id })
    .from(patients)
    .where(and(eq(patients.clinicId, clinicId), eq(patients.id, patientId)))
    .then(firstRow);

/** A doctor's open visits of any day, by status. */
export const countOpenByStatus = (tx: Tx, clinicId: string, doctorId: string) =>
  tx
    .select({ status: visits.status, count: sql<number>`count(*)::int` })
    .from(visits)
    .where(
      and(
        eq(visits.clinicId, clinicId),
        eq(visits.doctorId, doctorId),
        inArray(visits.status, OPEN_VISIT_STATUSES),
      ),
    )
    .groupBy(visits.status);
