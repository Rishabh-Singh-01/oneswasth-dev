import { and, asc, eq, gte, isNull, sql } from "drizzle-orm";
import {
  clinicDateExceptions,
  clinicHours,
  clinicMemberships,
  clinics,
  doctorAvailability,
  doctorDateExceptions,
  doctorProfiles,
  doctorScheduleBlocks,
  users,
} from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";

/** The queries for what decides a doctor's day. `doctorId` narrows them to one doctor. */

export type RuleScope = {
  /** The clinic's date; no rule of a day before it is read. */
  today: string;
  doctorId?: string | undefined;
};

export const selectClinicHours = (tx: Tx, clinicId: string) =>
  tx
    .select({
      weekday: clinicHours.weekday,
      startsAt: clinicHours.opensAt,
      endsAt: clinicHours.closesAt,
    })
    .from(clinicHours)
    .where(and(eq(clinicHours.clinicId, clinicId), isNull(clinicHours.retiredAt)));

export const selectClinicExceptions = (tx: Tx, clinicId: string, today: string) =>
  tx
    .select({
      date: clinicDateExceptions.date,
      startsAt: clinicDateExceptions.opensAt,
      endsAt: clinicDateExceptions.closesAt,
    })
    .from(clinicDateExceptions)
    .where(
      and(
        eq(clinicDateExceptions.clinicId, clinicId),
        isNull(clinicDateExceptions.cancelledAt),
        gte(clinicDateExceptions.date, today),
      ),
    );

export const selectScheduleBlocks = (tx: Tx, clinicId: string, { doctorId }: RuleScope) =>
  tx
    .select({
      doctorId: doctorScheduleBlocks.doctorId,
      weekday: doctorScheduleBlocks.weekday,
      startsAt: doctorScheduleBlocks.startsAt,
      endsAt: doctorScheduleBlocks.endsAt,
    })
    .from(doctorScheduleBlocks)
    .where(
      and(
        eq(doctorScheduleBlocks.clinicId, clinicId),
        isNull(doctorScheduleBlocks.retiredAt),
        doctorId ? eq(doctorScheduleBlocks.doctorId, doctorId) : undefined,
      ),
    );

export const selectDoctorExceptions = (tx: Tx, clinicId: string, scope: RuleScope) =>
  tx
    .select({
      doctorId: doctorDateExceptions.doctorId,
      date: doctorDateExceptions.date,
      startsAt: doctorDateExceptions.startsAt,
      endsAt: doctorDateExceptions.endsAt,
    })
    .from(doctorDateExceptions)
    .where(
      and(
        eq(doctorDateExceptions.clinicId, clinicId),
        isNull(doctorDateExceptions.cancelledAt),
        gte(doctorDateExceptions.date, scope.today),
        scope.doctorId ? eq(doctorDateExceptions.doctorId, scope.doctorId) : undefined,
      ),
    );

/** Every doctor with their slot length, whether they work here, and whether they are Absent today. */
export const selectDoctorFacts = (tx: Tx, clinicId: string, { today, doctorId }: RuleScope) =>
  tx
    .select({
      id: doctorProfiles.id,
      slotMinutes: doctorProfiles.slotMinutes,
      isActive: sql<boolean>`${clinicMemberships.status} = 'active' and ${users.status} = 'active'`,
      isAbsentToday: sql<boolean>`coalesce(${doctorAvailability.status} = 'absent', false)`,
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
    .orderBy(asc(doctorProfiles.id));

// ---- the clinic's clock ------------------------------------------------------------------------------

/** Minutes since midnight at the clinic of an instant (ADR §8: the database does timezones). */
const MINUTE_OF_DAY = (instant: string) =>
  sql<number>`(extract(epoch from (${instant}::timestamptz at time zone ${clinics.timezone})::time) / 60)::float8`;

/** An instant as the clinic's calendar and clock show it. */
export const selectLocalTime = (tx: Tx, clinicId: string, instant: Date) => {
  const at = instant.toISOString();
  return tx
    .select({
      date: sql<string>`to_char(${at}::timestamptz at time zone ${clinics.timezone}, 'YYYY-MM-DD')`,
      minute: MINUTE_OF_DAY(at),
      hasStarted: sql<boolean>`${at}::timestamptz <= now()`,
    })
    .from(clinics)
    .where(eq(clinics.id, clinicId))
    .then(firstRow);
};

/** The instants of times of one clinic day that are still to come, in order. */
export const selectComingInstants = async (
  tx: Tx,
  clinicId: string,
  date: string,
  minutes: readonly number[],
): Promise<string[]> => {
  const rows = await tx.execute<{ at: string }>(sql`
    select to_char(slot.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as at
    from app.clinics c
    cross join lateral (
      select (${date}::date + make_interval(mins => m::int)) at time zone c.timezone as at
      from jsonb_array_elements_text(${JSON.stringify(minutes)}::jsonb) as m
    ) slot
    where c.id = ${clinicId} and slot.at > now()
    order by slot.at`);
  return rows.map((r) => r.at);
};
