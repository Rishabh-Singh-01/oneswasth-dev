import type { MembershipStatus, Role } from "@oneswasth/shared";
import { and, asc, desc, eq, gt, inArray, isNull, lt, sql } from "drizzle-orm";
import { clinicMemberships, doctorProfiles, doctorScheduleBlocks, users } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";

// ---- doctors ---------------------------------------------------------------------------------------

const weeklyBlockCount = sql<number>`(select count(*)::int from ${doctorScheduleBlocks}
  where ${doctorScheduleBlocks.clinicId} = ${doctorProfiles.clinicId}
    and ${doctorScheduleBlocks.doctorId} = ${doctorProfiles.id}
    and ${doctorScheduleBlocks.retiredAt} is null)`;

const doctorColumns = {
  id: doctorProfiles.id,
  userId: clinicMemberships.userId,
  fullName: users.fullName,
  status: clinicMemberships.status,
  specialization: doctorProfiles.specialization,
  registrationNumber: doctorProfiles.registrationNumber,
  room: doctorProfiles.room,
  slotMinutes: doctorProfiles.slotMinutes,
  version: doctorProfiles.version,
  weeklyBlockCount,
};

const doctorQuery = (tx: Tx) =>
  tx
    .select(doctorColumns)
    .from(doctorProfiles)
    .innerJoin(
      clinicMemberships,
      and(
        eq(clinicMemberships.clinicId, doctorProfiles.clinicId),
        eq(clinicMemberships.id, doctorProfiles.id),
      ),
    )
    .innerJoin(users, eq(users.id, clinicMemberships.userId));

/** Doctors in creation order (UUIDv7 ids), keyset on `id`. */
export const selectDoctors = (
  tx: Tx,
  clinicId: string,
  afterId: string | undefined,
  limit: number,
) =>
  doctorQuery(tx)
    .where(
      and(
        eq(doctorProfiles.clinicId, clinicId),
        afterId ? gt(doctorProfiles.id, afterId) : undefined,
      ),
    )
    .orderBy(asc(doctorProfiles.id))
    .limit(limit);

export const selectDoctor = (tx: Tx, clinicId: string, doctorId: string) =>
  doctorQuery(tx)
    .where(and(eq(doctorProfiles.clinicId, clinicId), eq(doctorProfiles.id, doctorId)))
    .then(firstRow);

/** Row-locks the profile (after the clinic lock, BE-TX-3). */
export const lockDoctor = (tx: Tx, clinicId: string, doctorId: string) =>
  tx
    .select({
      id: doctorProfiles.id,
      specialization: doctorProfiles.specialization,
      registrationNumber: doctorProfiles.registrationNumber,
      room: doctorProfiles.room,
      slotMinutes: doctorProfiles.slotMinutes,
      version: doctorProfiles.version,
    })
    .from(doctorProfiles)
    .where(and(eq(doctorProfiles.clinicId, clinicId), eq(doctorProfiles.id, doctorId)))
    .for("update")
    .then(firstRow);

export const updateDoctorProfile = (
  tx: Tx,
  clinicId: string,
  doctorId: string,
  userId: string,
  set: Partial<typeof doctorProfiles.$inferInsert>,
) =>
  tx
    .update(doctorProfiles)
    .set({
      ...set,
      version: sql`${doctorProfiles.version} + 1`,
      updatedBy: userId,
      updatedAt: new Date(),
    })
    .where(and(eq(doctorProfiles.clinicId, clinicId), eq(doctorProfiles.id, doctorId)));

export const selectActiveBlocks = (tx: Tx, clinicId: string, doctorId: string) =>
  tx
    .select({
      weekday: doctorScheduleBlocks.weekday,
      startsAt: doctorScheduleBlocks.startsAt,
      endsAt: doctorScheduleBlocks.endsAt,
    })
    .from(doctorScheduleBlocks)
    .where(
      and(
        eq(doctorScheduleBlocks.clinicId, clinicId),
        eq(doctorScheduleBlocks.doctorId, doctorId),
        isNull(doctorScheduleBlocks.retiredAt),
      ),
    )
    .orderBy(asc(doctorScheduleBlocks.weekday), asc(doctorScheduleBlocks.startsAt));

export const retireActiveBlocks = (tx: Tx, clinicId: string, doctorId: string) =>
  tx
    .update(doctorScheduleBlocks)
    .set({ retiredAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(doctorScheduleBlocks.clinicId, clinicId),
        eq(doctorScheduleBlocks.doctorId, doctorId),
        isNull(doctorScheduleBlocks.retiredAt),
      ),
    );

export const insertBlocks = (tx: Tx, rows: (typeof doctorScheduleBlocks.$inferInsert)[]) =>
  rows.length ? tx.insert(doctorScheduleBlocks).values(rows) : Promise.resolve();

/** Active roles of each user in this clinic, for the "Owner" chip. One query for a whole page. */
export const selectActiveRoles = (tx: Tx, clinicId: string, userIds: string[]) =>
  userIds.length === 0
    ? Promise.resolve([] as { userId: string; role: Role }[])
    : tx
        .select({ userId: clinicMemberships.userId, role: clinicMemberships.role })
        .from(clinicMemberships)
        .where(
          and(
            eq(clinicMemberships.clinicId, clinicId),
            eq(clinicMemberships.status, "active"),
            inArray(clinicMemberships.userId, userIds),
          ),
        );

export const countActiveDoctors = (tx: Tx, clinicId: string) =>
  tx
    .select({ n: sql<number>`count(*)::int` })
    .from(clinicMemberships)
    .innerJoin(users, eq(users.id, clinicMemberships.userId))
    .where(
      and(
        eq(clinicMemberships.clinicId, clinicId),
        eq(clinicMemberships.role, "doctor"),
        eq(clinicMemberships.status, "active"),
        eq(users.status, "active"),
      ),
    )
    .then((r) => r[0]?.n ?? 0);

// ---- memberships (doctor and receptionist status) ---------------------------------------------------

const membershipColumns = {
  id: clinicMemberships.id,
  userId: clinicMemberships.userId,
  role: clinicMemberships.role,
  status: clinicMemberships.status,
  userStatus: users.status,
};

/**
 * The membership with this id and role, row-locked, with the user's account status. The lock is
 * taken on the membership alone (a `FOR UPDATE OF` over a join cannot name a schema-qualified
 * table), then the user's status is read.
 */
export async function lockMembership(tx: Tx, clinicId: string, id: string, role: Role) {
  const membership = await tx
    .select({
      id: clinicMemberships.id,
      userId: clinicMemberships.userId,
      role: clinicMemberships.role,
      status: clinicMemberships.status,
    })
    .from(clinicMemberships)
    .where(
      and(
        eq(clinicMemberships.clinicId, clinicId),
        eq(clinicMemberships.id, id),
        eq(clinicMemberships.role, role),
      ),
    )
    .for("update")
    .then(firstRow);
  if (!membership) {
    return undefined;
  }
  const user = await tx
    .select({ userStatus: users.status })
    .from(users)
    .where(eq(users.id, membership.userId))
    .then(firstRow);
  return user && { ...membership, userStatus: user.userStatus };
}

export const selectMembership = (tx: Tx, clinicId: string, id: string, role: Role) =>
  tx
    .select(membershipColumns)
    .from(clinicMemberships)
    .innerJoin(users, eq(users.id, clinicMemberships.userId))
    .where(
      and(
        eq(clinicMemberships.clinicId, clinicId),
        eq(clinicMemberships.id, id),
        eq(clinicMemberships.role, role),
      ),
    )
    .then(firstRow);

export const setMembershipStatus = (
  tx: Tx,
  clinicId: string,
  id: string,
  status: MembershipStatus,
) =>
  tx
    .update(clinicMemberships)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(clinicMemberships.clinicId, clinicId), eq(clinicMemberships.id, id)));

// ---- receptionists -----------------------------------------------------------------------------------

const receptionistColumns = {
  id: clinicMemberships.id,
  fullName: users.fullName,
  mobileE164: users.mobileE164,
  status: clinicMemberships.status,
};

const receptionistQuery = (tx: Tx) =>
  tx
    .select(receptionistColumns)
    .from(clinicMemberships)
    .innerJoin(users, eq(users.id, clinicMemberships.userId));

/** Newest first (UUIDv7 ids), keyset on `id`. */
export const selectReceptionists = (
  tx: Tx,
  clinicId: string,
  beforeId: string | undefined,
  limit: number,
) =>
  receptionistQuery(tx)
    .where(
      and(
        eq(clinicMemberships.clinicId, clinicId),
        eq(clinicMemberships.role, "receptionist"),
        beforeId ? lt(clinicMemberships.id, beforeId) : undefined,
      ),
    )
    .orderBy(desc(clinicMemberships.id))
    .limit(limit);

export const selectReceptionist = (tx: Tx, clinicId: string, id: string) =>
  receptionistQuery(tx)
    .where(
      and(
        eq(clinicMemberships.clinicId, clinicId),
        eq(clinicMemberships.role, "receptionist"),
        eq(clinicMemberships.id, id),
      ),
    )
    .then(firstRow);
