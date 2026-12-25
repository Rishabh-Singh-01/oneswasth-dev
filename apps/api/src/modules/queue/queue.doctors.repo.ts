import { and, asc, eq, sql } from "drizzle-orm";
import { clinicMemberships, doctorAvailability, doctorProfiles, users } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";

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

/** One doctor of the clinic, active or not. */
export const selectDoctor = (tx: Tx, clinicId: string, today: string, doctorId: string) =>
  selectDoctors(tx, clinicId, today, doctorId).then(firstRow);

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
