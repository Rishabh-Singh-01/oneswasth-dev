import type { AppointmentPeriod } from "@oneswasth/shared";
import { and, asc, desc, eq, gt, inArray, isNotNull, lt, or, type SQL, sql } from "drizzle-orm";
import { appointments, clinicMemberships, patients, users, visits } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";

const columns = {
  id: appointments.id,
  status: appointments.status,
  startsAt: appointments.startsAt,
  slotMinutes: appointments.slotMinutes,
  clinicDate: appointments.clinicDate,
  patientId: appointments.patientId,
  patientNumber: patients.patientNumber,
  patientName: patients.fullName,
  gender: patients.gender,
  dob: patients.dob,
  ageYears: patients.ageYears,
  ageRecordedOn: patients.ageRecordedOn,
  mobileE164: patients.mobileE164,
  doctorId: appointments.doctorId,
  doctorName: users.fullName,
  reason: appointments.reason,
  arrivedAt: appointments.arrivedAt,
  cancelledFrom: appointments.cancelledFrom,
  attentionReason: appointments.attentionReason,
  version: appointments.version,
};

const selectAppointments = (tx: Tx, clinicId: string, where: SQL | undefined) =>
  tx
    .select(columns)
    .from(appointments)
    .innerJoin(
      patients,
      and(eq(patients.clinicId, appointments.clinicId), eq(patients.id, appointments.patientId)),
    )
    .innerJoin(
      clinicMemberships,
      and(
        eq(clinicMemberships.clinicId, appointments.clinicId),
        eq(clinicMemberships.id, appointments.doctorId),
      ),
    )
    .innerJoin(users, eq(users.id, clinicMemberships.userId))
    .where(and(eq(appointments.clinicId, clinicId), where))
    .$dynamic();

export type AppointmentView = Awaited<ReturnType<typeof selectAppointments>>[number];

const byTime = [asc(appointments.startsAt), asc(appointments.id)];

export const selectAppointmentView = (tx: Tx, clinicId: string, id: string) =>
  selectAppointments(tx, clinicId, eq(appointments.id, id)).then(firstRow);

export const selectAppointmentsOfDay = (tx: Tx, clinicId: string, date: string) =>
  selectAppointments(tx, clinicId, eq(appointments.clinicDate, date)).orderBy(...byTime);

/** Flagged, or never dealt with on its day. */
const needsAttention = (today: string) =>
  and(
    eq(appointments.status, "scheduled"),
    or(lt(appointments.clinicDate, today), isNotNull(appointments.attentionReason)),
  );

type Position = { sortKey: Date; id: string };
type Page = { today: string; after: Position | undefined; limit: number };

const laterThan = (p: Position | undefined) =>
  p &&
  or(
    gt(appointments.startsAt, p.sortKey),
    and(eq(appointments.startsAt, p.sortKey), gt(appointments.id, p.id)),
  );

const earlierThan = (p: Position | undefined) =>
  p &&
  or(
    lt(appointments.startsAt, p.sortKey),
    and(eq(appointments.startsAt, p.sortKey), lt(appointments.id, p.id)),
  );

export const selectNeedingAttention = (tx: Tx, clinicId: string, page: Page) =>
  selectAppointments(tx, clinicId, and(needsAttention(page.today), laterThan(page.after)))
    .orderBy(...byTime)
    .limit(page.limit);

export const countNeedingAttention = (tx: Tx, clinicId: string, today: string) =>
  tx
    .select({ n: sql<number>`count(*)::int` })
    .from(appointments)
    .where(and(eq(appointments.clinicId, clinicId), needsAttention(today)))
    .then((rows) => rows[0]?.n ?? 0);

const inPeriod = (when: AppointmentPeriod, today: string): SQL | undefined => {
  switch (when) {
    case "today":
      return eq(appointments.clinicDate, today);
    case "upcoming":
      // A later day's appointment that is not scheduled is a cancelled one: nobody to expect.
      return and(gt(appointments.clinicDate, today), eq(appointments.status, "scheduled"));
    case "past":
      return lt(appointments.clinicDate, today);
    default:
      return when satisfies never;
  }
};

/** A doctor's own appointments of a period; the past newest first. */
export const selectOfDoctor = (
  tx: Tx,
  clinicId: string,
  page: Page & { doctorId: string; when: AppointmentPeriod },
) => {
  const { doctorId, when, today, after, limit } = page;
  const isPast = when === "past";
  const where = and(
    eq(appointments.doctorId, doctorId),
    inPeriod(when, today),
    isPast ? earlierThan(after) : laterThan(after),
  );
  return selectAppointments(tx, clinicId, where)
    .orderBy(...(isPast ? [desc(appointments.startsAt), desc(appointments.id)] : byTime))
    .limit(limit);
};

const NO_COUNTS = { todayCount: 0, upcomingCount: 0, flaggedCount: 0 };

/** For the doctor's tabs and notice. */
export const countOfDoctor = (tx: Tx, clinicId: string, doctorId: string, today: string) =>
  tx
    .select({
      todayCount: sql<number>`(count(*) filter (where ${appointments.clinicDate} = ${today}))::int`,
      upcomingCount: sql<number>`(count(*) filter (where ${appointments.clinicDate} > ${today}
        and ${appointments.status} = 'scheduled'))::int`,
      flaggedCount: sql<number>`(count(*) filter (where ${appointments.clinicDate} > ${today}
        and ${appointments.attentionReason} is not null))::int`,
    })
    .from(appointments)
    .where(
      and(
        eq(appointments.clinicId, clinicId),
        eq(appointments.doctorId, doctorId),
        sql`${appointments.clinicDate} >= ${today}`,
      ),
    )
    .then((rows) => rows[0] ?? NO_COUNTS);

/** For each of these appointments its visit: the one that is not cancelled, else the last. */
export const selectVisitsOf = (tx: Tx, clinicId: string, appointmentIds: string[]) =>
  tx
    .selectDistinctOn([visits.appointmentId], {
      appointmentId: visits.appointmentId,
      id: visits.id,
      status: visits.status,
      version: visits.version,
    })
    .from(visits)
    .where(and(eq(visits.clinicId, clinicId), inArray(visits.appointmentId, appointmentIds)))
    .orderBy(
      visits.appointmentId,
      asc(sql`${visits.status} = 'cancelled'`),
      desc(visits.visitNumber),
    );

export type LinkedVisit = Awaited<ReturnType<typeof selectVisitsOf>>[number];

/** The plain row, to know whose locks to take. */
export const selectAppointment = (tx: Tx, clinicId: string, id: string) =>
  tx
    .select()
    .from(appointments)
    .where(and(eq(appointments.clinicId, clinicId), eq(appointments.id, id)))
    .then(firstRow);

/** `undefined` when the id is already taken, also by another clinic's appointment. */
export const insertAppointment = (tx: Tx, row: typeof appointments.$inferInsert) =>
  tx
    .insert(appointments)
    .values(row)
    .onConflictDoNothing({ target: appointments.id })
    .returning({ id: appointments.id })
    .then(firstRow);
