import type { FollowUpStatus, FollowUpView } from "@oneswasth/shared";
import { and, asc, desc, eq, gt, inArray, isNull, lt, lte, or, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  appointments,
  clinicMemberships,
  followUpEvents,
  followUps,
  patients,
  users,
  visits,
} from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";

const sourceVisits = alias(visits, "source_visits");
const resultingVisits = alias(visits, "resulting_visits");

const columns = {
  id: followUps.id,
  status: followUps.status,
  dueDate: followUps.dueDate,
  instructions: followUps.instructions,
  reminderChannel: followUps.reminderChannel,
  patientId: followUps.patientId,
  patientNumber: patients.patientNumber,
  patientName: patients.fullName,
  gender: patients.gender,
  dob: patients.dob,
  ageYears: patients.ageYears,
  ageRecordedOn: patients.ageRecordedOn,
  mobileE164: patients.mobileE164,
  assignedDoctorId: followUps.assignedDoctorId,
  assignedDoctorName: users.fullName,
  sourceVisit: {
    id: sourceVisits.id,
    visitNumber: sourceVisits.visitNumber,
    clinicDate: sourceVisits.clinicDate,
  },
  appointment: {
    id: appointments.id,
    status: appointments.status,
    startsAt: appointments.startsAt,
  },
  resultingVisit: {
    id: resultingVisits.id,
    visitNumber: resultingVisits.visitNumber,
    status: resultingVisits.status,
    clinicDate: resultingVisits.clinicDate,
  },
  completedAt: followUps.completedAt,
  completedByVisit: followUps.completedByVisit,
  cancelledAt: followUps.cancelledAt,
  cancelReason: followUps.cancelReason,
  createdAt: followUps.createdAt,
  updatedAt: followUps.updatedAt,
  version: followUps.version,
};

const selectFollowUps = (tx: Tx, clinicId: string, where: SQL | undefined) =>
  tx
    .select(columns)
    .from(followUps)
    .innerJoin(
      patients,
      and(eq(patients.clinicId, followUps.clinicId), eq(patients.id, followUps.patientId)),
    )
    .leftJoin(
      clinicMemberships,
      and(
        eq(clinicMemberships.clinicId, followUps.clinicId),
        eq(clinicMemberships.id, followUps.assignedDoctorId),
      ),
    )
    .leftJoin(users, eq(users.id, clinicMemberships.userId))
    .leftJoin(
      sourceVisits,
      and(
        eq(sourceVisits.clinicId, followUps.clinicId),
        eq(sourceVisits.id, followUps.sourceVisitId),
      ),
    )
    .leftJoin(
      appointments,
      and(
        eq(appointments.clinicId, followUps.clinicId),
        eq(appointments.id, followUps.appointmentId),
      ),
    )
    .leftJoin(
      resultingVisits,
      and(
        eq(resultingVisits.clinicId, followUps.clinicId),
        eq(resultingVisits.id, followUps.resultingVisitId),
      ),
    )
    .where(and(eq(followUps.clinicId, clinicId), where))
    .$dynamic();

export type FollowUpRecord = Awaited<ReturnType<typeof selectFollowUps>>[number];

export const selectFollowUpView = (tx: Tx, clinicId: string, id: string) =>
  selectFollowUps(tx, clinicId, eq(followUps.id, id)).then(firstRow);

/** Whose follow-ups: everyone's, one doctor's, or those nobody has taken. */
export type DoctorFilter = string | "unassigned" | undefined;

const ofDoctor = (doctorId: DoctorFilter) => {
  if (doctorId === undefined) {
    return;
  }
  return doctorId === "unassigned"
    ? isNull(followUps.assignedDoctorId)
    : eq(followUps.assignedDoctorId, doctorId);
};

type ActivePage = {
  view: Extract<FollowUpView, "due" | "upcoming">;
  doctorId: DoctorFilter;
  today: string;
  after: { sortKey: string; id: string } | undefined;
  limit: number;
};

/** Active ones, earliest due date first. */
export const selectActive = (tx: Tx, clinicId: string, page: ActivePage) => {
  const { view, doctorId, today, after, limit } = page;
  return selectFollowUps(
    tx,
    clinicId,
    and(
      eq(followUps.status, "active"),
      view === "due" ? lte(followUps.dueDate, today) : gt(followUps.dueDate, today),
      ofDoctor(doctorId),
      after &&
        or(
          gt(followUps.dueDate, after.sortKey),
          and(eq(followUps.dueDate, after.sortKey), gt(followUps.id, after.id)),
        ),
    ),
  )
    .orderBy(asc(followUps.dueDate), asc(followUps.id))
    .limit(limit);
};

type ClosedPage = {
  view: Extract<FollowUpView, "completed" | "cancelled">;
  doctorId: DoctorFilter;
  before: { sortKey: Date; id: string } | undefined;
  limit: number;
};

/** Closed ones, newest first. Nothing edits a closed one, so its last change is its closing. */
export const selectClosed = (tx: Tx, clinicId: string, page: ClosedPage) => {
  const { view, doctorId, before, limit } = page;
  return selectFollowUps(
    tx,
    clinicId,
    and(
      eq(followUps.status, view),
      sql`${followUps.status} <> 'active'`, // so that the partial index is used
      ofDoctor(doctorId),
      before &&
        or(
          lt(followUps.updatedAt, before.sortKey),
          and(eq(followUps.updatedAt, before.sortKey), lt(followUps.id, before.id)),
        ),
    ),
  )
    .orderBy(desc(followUps.updatedAt), desc(followUps.id))
    .limit(limit);
};

const DAY_MS = 86_400_000;
/** Above any number of days since 2000, so that closed ones come after active ones. */
const CLOSED_OFFSET = 10_000_000;

/** Orders active ones by due date, then the others from the latest due date back. */
const patientOrder = sql`(case when ${followUps.status} = 'active'
  then ${followUps.dueDate} - date '2000-01-01'
  else ${CLOSED_OFFSET}::int - (${followUps.dueDate} - date '2000-01-01') end)`;

/** The same number for a row that was read, for its cursor. */
export function patientSortKey({ status, dueDate }: { status: FollowUpStatus; dueDate: string }) {
  const days = (Date.parse(dueDate) - Date.parse("2000-01-01")) / DAY_MS;
  return status === "active" ? days : CLOSED_OFFSET - days;
}

type PatientPage = {
  patientId: string;
  status: FollowUpStatus | undefined;
  visitId: string | undefined;
  after: { sortKey: number; id: string } | undefined;
  limit: number;
};

export const selectOfPatient = (tx: Tx, clinicId: string, page: PatientPage) =>
  selectFollowUps(
    tx,
    clinicId,
    and(
      eq(followUps.patientId, page.patientId),
      page.status ? eq(followUps.status, page.status) : undefined,
      page.visitId ? eq(followUps.sourceVisitId, page.visitId) : undefined,
      page.after &&
        sql`(${patientOrder}, ${followUps.id}) > (${page.after.sortKey}::int, ${page.after.id}::uuid)`,
    ),
  )
    .orderBy(asc(patientOrder), asc(followUps.id))
    .limit(page.limit);

const NO_COUNTS = { overdue: 0, dueToday: 0, upcoming: 0, nextSevenDays: 0, callsToMake: 0 };
const countWhere = (condition: SQL) => sql<number>`(count(*) filter (where ${condition}))::int`;

export const countActive = (tx: Tx, clinicId: string, doctorId: DoctorFilter, today: string) =>
  tx
    .select({
      overdue: countWhere(sql`${followUps.dueDate} < ${today}`),
      dueToday: countWhere(sql`${followUps.dueDate} = ${today}`),
      upcoming: countWhere(sql`${followUps.dueDate} > ${today}`),
      nextSevenDays: countWhere(
        sql`${followUps.dueDate} > ${today} and ${followUps.dueDate} <= ${today}::date + 7`,
      ),
      callsToMake: countWhere(
        sql`${followUps.dueDate} <= ${today} and ${followUps.reminderChannel} = 'phone'`,
      ),
    })
    .from(followUps)
    .where(
      and(eq(followUps.clinicId, clinicId), eq(followUps.status, "active"), ofDoctor(doctorId)),
    )
    .then((rows) => rows[0] ?? NO_COUNTS);

/** The latest phone call of each. */
export const selectLastCalls = (tx: Tx, clinicId: string, followUpIds: string[]) =>
  tx
    .selectDistinctOn([followUpEvents.followUpId], {
      followUpId: followUpEvents.followUpId,
      outcome: followUpEvents.callOutcome,
      at: followUpEvents.at,
    })
    .from(followUpEvents)
    .where(
      and(
        eq(followUpEvents.clinicId, clinicId),
        inArray(followUpEvents.followUpId, followUpIds),
        eq(followUpEvents.kind, "call"),
      ),
    )
    .orderBy(asc(followUpEvents.followUpId), desc(followUpEvents.at), desc(followUpEvents.id));

export type LastCallRow = Awaited<ReturnType<typeof selectLastCalls>>[number];

/** The latest `limit` events, newest first. */
export const selectEvents = (tx: Tx, clinicId: string, followUpId: string, limit: number) =>
  tx
    .select({
      id: followUpEvents.id,
      kind: followUpEvents.kind,
      at: followUpEvents.at,
      actorName: users.fullName,
      toStatus: followUpEvents.toStatus,
      dueDate: followUpEvents.dueDate,
      callOutcome: followUpEvents.callOutcome,
      isCorrection: followUpEvents.isCorrection,
    })
    .from(followUpEvents)
    .innerJoin(users, eq(users.id, followUpEvents.actorId))
    .where(and(eq(followUpEvents.clinicId, clinicId), eq(followUpEvents.followUpId, followUpId)))
    .orderBy(desc(followUpEvents.at), desc(followUpEvents.id))
    .limit(limit);

export type EventRow = Awaited<ReturnType<typeof selectEvents>>[number];

export const lockFollowUp = (tx: Tx, clinicId: string, id: string) =>
  tx
    .select()
    .from(followUps)
    .where(and(eq(followUps.clinicId, clinicId), eq(followUps.id, id)))
    .for("update")
    .then(firstRow);

/** `undefined` when the id is already taken, also by another clinic's follow-up. */
export const insertFollowUp = (tx: Tx, row: typeof followUps.$inferInsert) =>
  tx
    .insert(followUps)
    .values(row)
    .onConflictDoNothing({ target: followUps.id })
    .returning({ id: followUps.id })
    .then(firstRow);
