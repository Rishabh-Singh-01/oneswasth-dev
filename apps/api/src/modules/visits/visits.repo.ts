import type { VisitStatus } from "@oneswasth/shared";
import { and, asc, desc, eq, inArray, lt, sql } from "drizzle-orm";
import {
  clinicMemberships,
  consultationNotes,
  doctorProfiles,
  patients,
  users,
  visits,
} from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";

/** A doctor saw the patient. */
const SEEN: VisitStatus[] = ["consulting", "completed"];
/** Of the original note, in the visit history. */
const PREVIEW_CHARS = 160;

/** What decides who may write a note, and when. */
const accessColumns = {
  id: visits.id,
  doctorId: visits.doctorId,
  status: visits.status,
  cancelReason: visits.cancelReason,
};

const byId = (clinicId: string, visitId: string) =>
  and(eq(visits.clinicId, clinicId), eq(visits.id, visitId));

export const selectVisitAccess = (tx: Tx, clinicId: string, visitId: string) =>
  tx.select(accessColumns).from(visits).where(byId(clinicId, visitId)).then(firstRow);

export const lockVisitAccess = (tx: Tx, clinicId: string, visitId: string) =>
  tx.select(accessColumns).from(visits).where(byId(clinicId, visitId)).for("update").then(firstRow);

const doctorOfNote = and(
  eq(clinicMemberships.clinicId, consultationNotes.clinicId),
  eq(clinicMemberships.id, consultationNotes.doctorId),
);
const doctorOfVisit = and(
  eq(clinicMemberships.clinicId, visits.clinicId),
  eq(clinicMemberships.id, visits.doctorId),
);

const noteColumns = {
  id: consultationNotes.id,
  visitId: consultationNotes.visitId,
  doctorId: consultationNotes.doctorId,
  entryNumber: consultationNotes.entryNumber,
  doctorName: users.fullName,
  body: consultationNotes.body,
  createdAt: consultationNotes.createdAt,
};

/** A visit's notes in the order they were written. */
export const selectNotes = (tx: Tx, clinicId: string, visitId: string) =>
  tx
    .select(noteColumns)
    .from(consultationNotes)
    .innerJoin(clinicMemberships, doctorOfNote)
    .innerJoin(users, eq(users.id, clinicMemberships.userId))
    .where(and(eq(consultationNotes.clinicId, clinicId), eq(consultationNotes.visitId, visitId)))
    .orderBy(asc(consultationNotes.entryNumber));

export type NoteRow = Awaited<ReturnType<typeof selectNotes>>[number];

export const selectNote = (tx: Tx, clinicId: string, noteId: string) =>
  tx
    .select(noteColumns)
    .from(consultationNotes)
    .innerJoin(clinicMemberships, doctorOfNote)
    .innerJoin(users, eq(users.id, clinicMemberships.userId))
    .where(and(eq(consultationNotes.clinicId, clinicId), eq(consultationNotes.id, noteId)))
    .then(firstRow);

/** 0 when the visit has no notes. */
export const selectLastEntryNumber = (tx: Tx, clinicId: string, visitId: string) =>
  tx
    .select({ last: sql<number>`coalesce(max(${consultationNotes.entryNumber}), 0)::int` })
    .from(consultationNotes)
    .where(and(eq(consultationNotes.clinicId, clinicId), eq(consultationNotes.visitId, visitId)))
    .then((rows) => rows[0]?.last ?? 0);

/** `undefined` when the id is already taken, also by another clinic's note. */
export const insertNote = (tx: Tx, row: typeof consultationNotes.$inferInsert) =>
  tx
    .insert(consultationNotes)
    .values(row)
    .onConflictDoNothing({ target: consultationNotes.id })
    .returning({ id: consultationNotes.id })
    .then(firstRow);

/** How many notes each visit has and how the original starts, for a page of visits. */
export const selectNoteSummaries = (tx: Tx, clinicId: string, visitIds: string[]) =>
  tx
    .select({
      visitId: consultationNotes.visitId,
      count: sql<number>`count(*)::int`,
      preview: sql<string | null>`max(left(${consultationNotes.body}, ${PREVIEW_CHARS}::int))
        filter (where ${consultationNotes.entryNumber} = 1)`,
    })
    .from(consultationNotes)
    .where(
      and(eq(consultationNotes.clinicId, clinicId), inArray(consultationNotes.visitId, visitIds)),
    )
    .groupBy(consultationNotes.visitId);

export type NoteSummaryRow = Awaited<ReturnType<typeof selectNoteSummaries>>[number];

export const selectPatientId = (tx: Tx, clinicId: string, patientId: string) =>
  tx
    .select({ id: patients.id })
    .from(patients)
    .where(and(eq(patients.clinicId, clinicId), eq(patients.id, patientId)))
    .then(firstRow);

type HistoryFilter = {
  patientId: string;
  status: VisitStatus | undefined;
  beforeNumber: number | undefined;
  limit: number;
};

/** A patient's visits, newest first, keyset on the visit number (unique in a clinic). */
export const selectPatientVisits = (tx: Tx, clinicId: string, filter: HistoryFilter) =>
  tx
    .select({
      id: visits.id,
      visitNumber: visits.visitNumber,
      type: visits.visitType,
      status: visits.status,
      clinicDate: visits.clinicDate,
      registeredAt: visits.registeredAt,
      reason: visits.reason,
      doctorName: users.fullName,
      doctorSpecialization: doctorProfiles.specialization,
    })
    .from(visits)
    .leftJoin(clinicMemberships, doctorOfVisit)
    .leftJoin(users, eq(users.id, clinicMemberships.userId))
    .leftJoin(
      doctorProfiles,
      and(eq(doctorProfiles.clinicId, visits.clinicId), eq(doctorProfiles.id, visits.doctorId)),
    )
    .where(
      and(
        eq(visits.clinicId, clinicId),
        eq(visits.patientId, filter.patientId),
        filter.status ? eq(visits.status, filter.status) : undefined,
        filter.beforeNumber === undefined ? undefined : lt(visits.visitNumber, filter.beforeNumber),
      ),
    )
    .orderBy(desc(visits.visitNumber))
    .limit(filter.limit);

export type HistoryRow = Awaited<ReturnType<typeof selectPatientVisits>>[number];

/** The newest visit in which a doctor saw each of these patients. */
export const selectLastVisits = (tx: Tx, clinicId: string, patientIds: string[]) =>
  tx
    .selectDistinctOn([visits.patientId], {
      patientId: visits.patientId,
      visitId: visits.id,
      clinicDate: visits.clinicDate,
      doctorName: users.fullName,
    })
    .from(visits)
    .leftJoin(clinicMemberships, doctorOfVisit)
    .leftJoin(users, eq(users.id, clinicMemberships.userId))
    .where(
      and(
        eq(visits.clinicId, clinicId),
        inArray(visits.patientId, patientIds),
        inArray(visits.status, SEEN),
      ),
    )
    .orderBy(asc(visits.patientId), desc(visits.visitNumber));

export type LastVisitRow = Awaited<ReturnType<typeof selectLastVisits>>[number];

/** The patients of the newest visits a doctor saw; one who came twice is in it twice. */
export const selectSeenPatientIds = (tx: Tx, clinicId: string, doctorId: string, limit: number) =>
  tx
    .select({ patientId: visits.patientId })
    .from(visits)
    .where(
      and(
        eq(visits.clinicId, clinicId),
        eq(visits.doctorId, doctorId),
        inArray(visits.status, SEEN),
      ),
    )
    .orderBy(desc(visits.visitNumber))
    .limit(limit);
