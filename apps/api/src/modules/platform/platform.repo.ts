import { type MembershipStatus, newId, type Role } from "@oneswasth/shared";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  clinicMemberships,
  clinicSettings,
  clinics,
  doctorProfiles,
  documentFiles,
  users,
} from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";

type ClinicInsert = typeof clinics.$inferInsert;

// ---- clinics (keyed by id or code; the table is the tenant) --------------------------------------

export const clinicByCode = (tx: Tx, code: string) =>
  tx.select().from(clinics).where(eq(clinics.code, code)).then(firstRow);

export const clinicById = (tx: Tx, clinicId: string) =>
  tx.select().from(clinics).where(eq(clinics.id, clinicId)).then(firstRow);

/** Row-locks the clinic for a read-modify-write. */
export const lockClinic = (tx: Tx, clinicId: string) =>
  tx.select().from(clinics).where(eq(clinics.id, clinicId)).for("update").then(firstRow);

/** `undefined` when a clinic with this id already exists (idempotent create). */
export const insertClinic = (tx: Tx, row: ClinicInsert) =>
  tx
    .insert(clinics)
    .values(row)
    .onConflictDoNothing({ target: clinics.id })
    .returning({ id: clinics.id })
    .then(firstRow);

/** Every clinic has exactly one settings row, created with it. */
export const insertClinicSettings = (tx: Tx, clinicId: string) =>
  tx
    .insert(clinicSettings)
    .values({ clinicId })
    .onConflictDoNothing({ target: clinicSettings.clinicId });

export const updateClinic = (tx: Tx, clinicId: string, set: Partial<ClinicInsert>) =>
  tx
    .update(clinics)
    .set({ ...set, version: sql`${clinics.version} + 1`, updatedAt: new Date() })
    .where(eq(clinics.id, clinicId));

// ---- document files ------------------------------------------------------------------------------

/** Those of `paths` that a document of the clinic has, as its current or an earlier file. */
export const selectKnownPaths = (tx: Tx, clinicId: string, paths: string[]) =>
  tx
    .select({ path: documentFiles.storagePath })
    .from(documentFiles)
    .where(and(eq(documentFiles.clinicId, clinicId), inArray(documentFiles.storagePath, paths)))
    .then((rows) => rows.map((r) => r.path));

// ---- users (keyed by id or mobile) ---------------------------------------------------------------

export const userByMobile = (tx: Tx, mobile: string) =>
  tx.select().from(users).where(eq(users.mobileE164, mobile)).then(firstRow);

export const insertUser = (tx: Tx, row: typeof users.$inferInsert) => tx.insert(users).values(row);

export const updateUser = (tx: Tx, userId: string, set: Partial<typeof users.$inferInsert>) =>
  tx
    .update(users)
    .set({ ...set, updatedAt: new Date() })
    .where(eq(users.id, userId));

/** Revokes every access token the user holds that was issued before now (DB clock). */
export const revokeUserTokens = (tx: Tx, userId: string) =>
  tx
    .update(users)
    .set({ tokensValidAfter: sql`now()`, updatedAt: new Date() })
    .where(eq(users.id, userId));

// ---- memberships (always filtered by clinic_id) ---------------------------------------------------

const insertMemberships = (tx: Tx, rows: (typeof clinicMemberships.$inferInsert)[]) =>
  tx.insert(clinicMemberships).values(rows);

/** New memberships for one user; each doctor membership gets its profile in the same step. */
export async function insertStaffMemberships(
  tx: Tx,
  clinicId: string,
  userId: string,
  roles: Role[],
): Promise<void> {
  const rows = roles.map((role) => ({ id: newId(), clinicId, userId, role }));
  await insertMemberships(tx, rows);
  await insertDoctorProfiles(
    tx,
    clinicId,
    rows.filter((m) => m.role === "doctor").map((m) => m.id),
  );
}

/** A doctor profile shares its id with the doctor membership; safe to repeat. */
const insertDoctorProfiles = (tx: Tx, clinicId: string, membershipIds: string[]) =>
  membershipIds.length === 0
    ? Promise.resolve()
    : tx
        .insert(doctorProfiles)
        .values(membershipIds.map((id) => ({ id, clinicId })))
        .onConflictDoNothing({ target: doctorProfiles.id });

/** The user's own memberships and clinics, in a user-only context (see withAdminLookupTx). */
export const membershipsWithClinic = (tx: Tx, userId: string) =>
  tx
    .select({
      role: clinicMemberships.role,
      status: clinicMemberships.status,
      clinicId: clinics.id,
      clinicCode: clinics.code,
    })
    .from(clinicMemberships)
    .innerJoin(clinics, eq(clinics.id, clinicMemberships.clinicId))
    .where(eq(clinicMemberships.userId, userId));

export const activeReceptionist = (tx: Tx, clinicId: string) =>
  tx
    .select({ userId: clinicMemberships.userId })
    .from(clinicMemberships)
    .where(
      and(
        eq(clinicMemberships.clinicId, clinicId),
        eq(clinicMemberships.role, "receptionist"),
        eq(clinicMemberships.status, "active"),
      ),
    )
    .then(firstRow);

export const setMembershipsStatus = (
  tx: Tx,
  clinicId: string,
  userId: string,
  status: MembershipStatus,
  role?: Role,
) =>
  tx
    .update(clinicMemberships)
    .set({ status, updatedAt: new Date() })
    .where(
      and(
        eq(clinicMemberships.clinicId, clinicId),
        eq(clinicMemberships.userId, userId),
        ...(role ? [eq(clinicMemberships.role, role)] : []),
      ),
    );

export const clinicMembers = (tx: Tx, clinicId: string) =>
  tx
    .select({
      userId: users.id,
      fullName: users.fullName,
      mobileE164: users.mobileE164,
      userStatus: users.status,
      mustChangePassword: users.mustChangePassword,
      role: clinicMemberships.role,
      membershipStatus: clinicMemberships.status,
    })
    .from(clinicMemberships)
    .innerJoin(users, eq(users.id, clinicMemberships.userId))
    .where(eq(clinicMemberships.clinicId, clinicId));
