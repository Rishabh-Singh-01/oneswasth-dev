import type { SetupFacts, SetupStatus } from "@oneswasth/shared";
import { and, asc, eq, gte, isNull, or, sql } from "drizzle-orm";
import { clinicDateExceptions, clinicHours, clinicSettings, clinics } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { todayIn } from "../../lib/clinic-date";
import { firstRow } from "../../lib/rows";

const profileColumns = {
  id: clinics.id,
  code: clinics.code,
  name: clinics.name,
  address: clinics.address,
  city: clinics.city,
  primaryPhone: clinics.primaryPhone,
  email: clinics.email,
  timezone: clinics.timezone,
  setupStatus: clinics.setupStatus,
  version: clinics.version,
};

const settingsColumns = {
  receptionPhoneE164: clinicSettings.receptionPhoneE164,
  whatsappNumberE164: clinicSettings.whatsappNumberE164,
  locationUrl: clinicSettings.locationUrl,
  defaultReminderChannel: clinicSettings.defaultReminderChannel,
  version: clinicSettings.version,
  hoursVersion: clinicSettings.hoursVersion,
};

// ---- clinic + settings -----------------------------------------------------------------------------

export const selectClinicWithSettings = (tx: Tx, clinicId: string) =>
  tx
    .select({ clinic: profileColumns, settings: settingsColumns })
    .from(clinics)
    .innerJoin(clinicSettings, eq(clinicSettings.clinicId, clinics.id))
    .where(eq(clinics.id, clinicId))
    .then(firstRow);

export const selectToday = (tx: Tx, clinicId: string) =>
  tx
    .select({ today: todayIn(clinics.timezone) })
    .from(clinics)
    .where(eq(clinics.id, clinicId))
    .then(firstRow);

/**
 * Every setup mutation starts here: the clinic row is the first lock (BE-TX-3), then settings,
 * then doctor rows. One lock order, so two setup edits can never deadlock.
 */
export const lockClinic = (tx: Tx, clinicId: string) =>
  tx
    .select(profileColumns)
    .from(clinics)
    .where(eq(clinics.id, clinicId))
    .for("update")
    .then(firstRow);

export const updateClinicProfile = (
  tx: Tx,
  clinicId: string,
  set: Partial<typeof clinics.$inferInsert>,
) =>
  tx
    .update(clinics)
    .set({ ...set, version: sql`${clinics.version} + 1`, updatedAt: new Date() })
    .where(eq(clinics.id, clinicId));

/** Not a profile edit: the version stays, so open profile forms are not made stale. */
export const setSetupStatus = (tx: Tx, clinicId: string, status: SetupStatus) =>
  tx
    .update(clinics)
    .set({ setupStatus: status, updatedAt: new Date() })
    .where(eq(clinics.id, clinicId));

export const lockSettings = (tx: Tx, clinicId: string) =>
  tx
    .select(settingsColumns)
    .from(clinicSettings)
    .where(eq(clinicSettings.clinicId, clinicId))
    .for("update")
    .then(firstRow);

export const updateSettings = (
  tx: Tx,
  clinicId: string,
  userId: string,
  set: Partial<typeof clinicSettings.$inferInsert>,
) =>
  tx
    .update(clinicSettings)
    .set({
      ...set,
      version: sql`${clinicSettings.version} + 1`,
      updatedBy: userId,
      updatedAt: new Date(),
    })
    .where(eq(clinicSettings.clinicId, clinicId));

export const bumpHoursVersion = (tx: Tx, clinicId: string, userId: string) =>
  tx
    .update(clinicSettings)
    .set({
      hoursVersion: sql`${clinicSettings.hoursVersion} + 1`,
      updatedBy: userId,
      updatedAt: new Date(),
    })
    .where(eq(clinicSettings.clinicId, clinicId));

// ---- weekly hours ----------------------------------------------------------------------------------

export const selectActiveHours = (tx: Tx, clinicId: string) =>
  tx
    .select({
      weekday: clinicHours.weekday,
      opensAt: clinicHours.opensAt,
      closesAt: clinicHours.closesAt,
    })
    .from(clinicHours)
    .where(and(eq(clinicHours.clinicId, clinicId), isNull(clinicHours.retiredAt)))
    .orderBy(asc(clinicHours.weekday), asc(clinicHours.opensAt));

export const retireActiveHours = (tx: Tx, clinicId: string) =>
  tx
    .update(clinicHours)
    .set({ retiredAt: new Date(), updatedAt: new Date() })
    .where(and(eq(clinicHours.clinicId, clinicId), isNull(clinicHours.retiredAt)));

export const insertHours = (tx: Tx, rows: (typeof clinicHours.$inferInsert)[]) =>
  rows.length ? tx.insert(clinicHours).values(rows) : Promise.resolve();

// ---- date exceptions -------------------------------------------------------------------------------

const exceptionColumns = {
  id: clinicDateExceptions.id,
  date: clinicDateExceptions.date,
  kind: clinicDateExceptions.kind,
  opensAt: clinicDateExceptions.opensAt,
  closesAt: clinicDateExceptions.closesAt,
  note: clinicDateExceptions.note,
};

/** `undefined` when the id already exists (replay of a create). */
export const insertDateException = (tx: Tx, row: typeof clinicDateExceptions.$inferInsert) =>
  tx
    .insert(clinicDateExceptions)
    .values(row)
    .onConflictDoNothing({ target: clinicDateExceptions.id })
    .returning(exceptionColumns)
    .then(firstRow);

export const selectDateException = (tx: Tx, clinicId: string, id: string) =>
  tx
    .select(exceptionColumns)
    .from(clinicDateExceptions)
    .where(and(eq(clinicDateExceptions.clinicId, clinicId), eq(clinicDateExceptions.id, id)))
    .then(firstRow);

/** Row-locked, with its cancel state, for the cancel command. */
export const lockDateException = (tx: Tx, clinicId: string, id: string) =>
  tx
    .select({ ...exceptionColumns, cancelledAt: clinicDateExceptions.cancelledAt })
    .from(clinicDateExceptions)
    .where(and(eq(clinicDateExceptions.clinicId, clinicId), eq(clinicDateExceptions.id, id)))
    .for("update")
    .then(firstRow);

export const cancelDateException = (tx: Tx, clinicId: string, id: string, userId: string) =>
  tx
    .update(clinicDateExceptions)
    .set({ cancelledAt: new Date(), cancelledBy: userId, updatedAt: new Date() })
    .where(and(eq(clinicDateExceptions.clinicId, clinicId), eq(clinicDateExceptions.id, id)));

/** Active exceptions from `today` on, by (date, id); `after` is the previous page's last row. */
export const selectUpcomingDateExceptions = (
  tx: Tx,
  clinicId: string,
  today: string,
  after: { sortKey: string; id: string } | undefined,
  limit: number,
) =>
  tx
    .select(exceptionColumns)
    .from(clinicDateExceptions)
    .where(
      and(
        eq(clinicDateExceptions.clinicId, clinicId),
        isNull(clinicDateExceptions.cancelledAt),
        gte(clinicDateExceptions.date, today),
        after
          ? or(
              sql`${clinicDateExceptions.date} > ${after.sortKey}`,
              and(
                eq(clinicDateExceptions.date, after.sortKey),
                sql`${clinicDateExceptions.id} > ${after.id}`,
              ),
            )
          : undefined,
      ),
    )
    .orderBy(asc(clinicDateExceptions.date), asc(clinicDateExceptions.id))
    .limit(limit);

// ---- setup facts -----------------------------------------------------------------------------------

type FactsRow = {
  name: string | null;
  address: string | null;
  city: string | null;
  primary_phone: string | null;
  owners: number;
  scheduled_doctors: number;
  receptionists: number;
  hours_blocks: number;
};

/** One round trip: what the checklist rules in `@oneswasth/shared` need. */
export async function selectSetupFacts(tx: Tx, clinicId: string): Promise<SetupFacts | undefined> {
  const rows = await tx.execute<FactsRow>(sql`
    select c.name, c.address, c.city, c.primary_phone,
      (select count(*) from app.clinic_memberships m join app.users u on u.id = m.user_id
        where m.clinic_id = c.id and m.role = 'owner' and m.status = 'active' and u.status = 'active')::int as owners,
      (select count(*) from app.clinic_memberships m join app.users u on u.id = m.user_id
        where m.clinic_id = c.id and m.role = 'doctor' and m.status = 'active' and u.status = 'active'
          and exists (select 1 from app.doctor_schedule_blocks b
            where b.clinic_id = c.id and b.doctor_id = m.id and b.retired_at is null))::int as scheduled_doctors,
      (select count(*) from app.clinic_memberships m join app.users u on u.id = m.user_id
        where m.clinic_id = c.id and m.role = 'receptionist' and m.status = 'active' and u.status = 'active')::int as receptionists,
      (select count(*) from app.clinic_hours h
        where h.clinic_id = c.id and h.retired_at is null)::int as hours_blocks
    from app.clinics c where c.id = ${clinicId}`);
  const r = rows[0];
  return (
    r && {
      name: r.name,
      address: r.address,
      city: r.city,
      primaryPhone: r.primary_phone,
      activeOwners: r.owners,
      scheduledActiveDoctors: r.scheduled_doctors,
      activeReceptionists: r.receptionists,
      activeHoursBlocks: r.hours_blocks,
    }
  );
}
