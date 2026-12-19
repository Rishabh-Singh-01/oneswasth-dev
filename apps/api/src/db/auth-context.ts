import type { Language, Role } from "@oneswasth/shared";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "./client";
import { clinicMemberships, clinics, users } from "./schema";

export type AuthContext = {
  user: {
    id: string;
    fullName: string;
    mobileE164: string;
    email: string | null;
    status: "active" | "deactivated";
    mustChangePassword: boolean;
    preferredLanguage: Language;
  };
  /** `null` when the user has no active membership. */
  clinic: {
    id: string;
    code: string;
    name: string;
    timezone: string;
    subscriptionStatus: "active" | "inactive";
    suspendedAt: Date | null;
  } | null;
  /** Every active role in that clinic. */
  roles: Role[];
};

/**
 * Pipeline step 2: who is this user and which clinic do they belong to?
 *
 * One query, in a transaction where ONLY `app.user_id` is set. RLS then lets the user see their
 * own `users` row, their own memberships and the clinics those point at, and nothing else. There
 * is no security-definer function and no clinic context, so a mistake here cannot widen access.
 * Returns `null` when no `users` row exists for this id.
 */
export async function loadAuthContext(userId: string): Promise<AuthContext | null> {
  const rows = await getDb().transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    return tx
      .select({
        user: {
          id: users.id,
          fullName: users.fullName,
          mobileE164: users.mobileE164,
          email: users.email,
          status: users.status,
          mustChangePassword: users.mustChangePassword,
          preferredLanguage: users.preferredLanguage,
        },
        role: clinicMemberships.role,
        clinic: {
          id: clinics.id,
          code: clinics.code,
          name: clinics.name,
          timezone: clinics.timezone,
          subscriptionStatus: clinics.subscriptionStatus,
          suspendedAt: clinics.suspendedAt,
        },
      })
      .from(users)
      .leftJoin(
        clinicMemberships,
        and(eq(clinicMemberships.userId, users.id), eq(clinicMemberships.status, "active")),
      )
      .leftJoin(clinics, eq(clinics.id, clinicMemberships.clinicId))
      .where(eq(users.id, userId));
  });

  const first = rows[0];
  if (!first) return null;

  const clinicIds = new Set(rows.flatMap((r) => (r.clinic?.id ? [r.clinic.id] : [])));
  if (clinicIds.size > 1) {
    // Provisioning prevents this (one clinic per user). IDs only, no PHI.
    throw new Error(
      `user ${userId} has active memberships in ${clinicIds.size} clinics: ${[...clinicIds].join(", ")}`,
    );
  }

  return {
    user: first.user,
    clinic: first.clinic?.id ? first.clinic : null,
    roles: [...new Set(rows.flatMap((r) => (r.role ? [r.role] : [])))],
  };
}
