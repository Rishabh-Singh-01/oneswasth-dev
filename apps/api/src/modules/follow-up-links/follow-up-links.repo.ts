import { and, asc, eq, inArray, or, type SQL, sql } from "drizzle-orm";
import { appointments, followUpEvents, followUps, visits } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";

export type FollowUpRow = typeof followUps.$inferSelect;
export type FollowUpFields = Partial<
  Omit<FollowUpRow, "id" | "clinicId" | "patientId" | "version" | "createdBy" | "createdAt">
>;

/** Row-locks in id order: follow-ups are the last lock of every command (BE-TX-3). */
const lockWhere = (tx: Tx, clinicId: string, where: SQL | undefined) =>
  tx
    .select()
    .from(followUps)
    .where(and(eq(followUps.clinicId, clinicId), where))
    .orderBy(asc(followUps.id))
    .for("update");

export const lockFollowUpRows = (tx: Tx, clinicId: string, ids: string[]) =>
  lockWhere(tx, clinicId, inArray(followUps.id, ids));

/** Those named, and the active ones the appointment was booked from. */
export const lockForVisit = (
  tx: Tx,
  clinicId: string,
  { ids, appointmentId }: { ids: string[]; appointmentId: string | null },
) =>
  lockWhere(
    tx,
    clinicId,
    or(
      inArray(followUps.id, ids),
      appointmentId
        ? and(eq(followUps.appointmentId, appointmentId), eq(followUps.status, "active"))
        : undefined,
    ),
  );

export const lockOfVisits = (tx: Tx, clinicId: string, visitIds: string[]) =>
  lockWhere(tx, clinicId, inArray(followUps.resultingVisitId, visitIds));

export const updateFollowUp = (
  tx: Tx,
  followUp: Pick<FollowUpRow, "id" | "clinicId">,
  userId: string,
  set: FollowUpFields,
) =>
  tx
    .update(followUps)
    .set({
      ...set,
      version: sql`${followUps.version} + 1`,
      updatedBy: userId,
      updatedAt: new Date(),
    })
    .where(and(eq(followUps.clinicId, followUp.clinicId), eq(followUps.id, followUp.id)));

/** No row back when the id is already taken (a retried phone call). */
export const insertEvent = (tx: Tx, row: typeof followUpEvents.$inferInsert) =>
  tx
    .insert(followUpEvents)
    .values(row)
    .onConflictDoNothing({ target: followUpEvents.id })
    .returning({ id: followUpEvents.id });

export const selectVisitStatus = (tx: Tx, clinicId: string, visitId: string) =>
  tx
    .select({ status: visits.status })
    .from(visits)
    .where(and(eq(visits.clinicId, clinicId), eq(visits.id, visitId)))
    .then((rows) => rows[0]?.status);

export const selectAppointmentStatus = (tx: Tx, clinicId: string, appointmentId: string) =>
  tx
    .select({ status: appointments.status })
    .from(appointments)
    .where(and(eq(appointments.clinicId, clinicId), eq(appointments.id, appointmentId)))
    .then((rows) => rows[0]?.status);

type Owner = typeof followUps.patientId | typeof followUps.sourceVisitId;

/** Of each patient, or of each visit it was created in: the active follow-up that is due first. */
const selectNext = (tx: Tx, clinicId: string, owner: Owner, ids: string[]) =>
  tx
    .selectDistinctOn([owner], { ownerId: owner, id: followUps.id, dueDate: followUps.dueDate })
    .from(followUps)
    .where(
      and(eq(followUps.clinicId, clinicId), inArray(owner, ids), eq(followUps.status, "active")),
    )
    .orderBy(asc(owner), asc(followUps.dueDate), asc(followUps.id));

export const selectNextOfPatients = (tx: Tx, clinicId: string, patientIds: string[]) =>
  selectNext(tx, clinicId, followUps.patientId, patientIds);
export const selectNextOfVisits = (tx: Tx, clinicId: string, visitIds: string[]) =>
  selectNext(tx, clinicId, followUps.sourceVisitId, visitIds);

export type NextRow = Awaited<ReturnType<typeof selectNextOfPatients>>[number];

export const countActiveOfDoctor = (tx: Tx, clinicId: string, doctorId: string) =>
  tx
    .select({ n: sql<number>`count(*)::int` })
    .from(followUps)
    .where(
      and(
        eq(followUps.clinicId, clinicId),
        eq(followUps.assignedDoctorId, doctorId),
        eq(followUps.status, "active"),
      ),
    )
    .then((rows) => rows[0]?.n ?? 0);
