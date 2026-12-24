import { isAllowedRoleSet, loginEmailFor, type MobileE164, type Role } from "@oneswasth/shared";
import { withAdminLookupTx, withAdminTx } from "../../db/with-admin-tx";
import { mapDbError } from "../../lib/db-errors";
import { AuthApiError } from "../../lib/supabase-auth";
import { recordAudit } from "../audit";
import { refreshSetupStatus } from "../clinic";
import { PlatformError } from "./platform.errors";
import { parseInput, UserInput } from "./platform.input";
import {
  clinicByCode,
  mobileOrThrow,
  needClinic,
  type PlatformCtx,
  resolveUser,
} from "./platform.lookup";
import * as repo from "./platform.repo";

const BAN_FOREVER = "876000h"; // ~100 years; GoTrue has no "permanent"

const mobileRegistered = (mobile: string) =>
  new PlatformError("conflict", `Mobile ${mobile} is already registered`, "mobile_registered");
const receptionistTaken = (code: string, article: "an" | "another" = "an") =>
  new PlatformError("conflict", `Clinic "${code}" already has ${article} active receptionist`);

export function createUsers({ auth, scope, newPassword }: PlatformCtx) {
  /** A GoTrue step after a committed DB change: failure is reported as `partial`, safe to re-run. */
  async function followUp(step: () => Promise<void>, what: string): Promise<void> {
    try {
      await step();
    } catch (err) {
      const why = err instanceof Error ? err.message : "unknown error";
      throw new PlatformError(
        "partial",
        `The database change was committed, but ${what} failed (${why}). Re-run the command to retry.`,
      );
    }
  }

  /**
   * Create the GoTrue user, then the app rows in one transaction. If the DB step fails the GoTrue
   * user is deleted again, so a failed provisioning leaves nothing behind.
   * `initialPassword` (dev seed and test fixtures only; the CLI never exposes it) sets a known
   * password and `must_change_password = false`. Otherwise a temp password is generated and the
   * user must change it at first login.
   */
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: GEN-FN-1 — sequential validation and create steps for one use case; a later WP may split it
  async function createUser(input: {
    clinicCode: string;
    fullName: string;
    mobile: string;
    roles: Role[];
    email?: string;
    initialPassword?: string;
  }): Promise<{ userId: string; mobile: MobileE164; tempPassword: string }> {
    const mobile = mobileOrThrow(input.mobile);
    const roles = [...new Set(input.roles)];
    if (!isAllowedRoleSet(roles)) {
      throw new PlatformError("invalid", `Role set [${roles.join(", ")}] is not allowed`);
    }
    const { fullName } = parseInput(UserInput, input);

    const clinic = await clinicByCode(input.clinicCode);
    const existing = await withAdminLookupTx({ mobile }, (tx) => repo.userByMobile(tx, mobile));
    if (existing) {
      throw mobileRegistered(mobile);
    }
    if (roles.includes("receptionist")) {
      const taken = await withAdminTx(scope(clinic.id), (tx) =>
        repo.activeReceptionist(tx, clinic.id),
      );
      if (taken) {
        throw receptionistTaken(clinic.code);
      }
    }

    const password = input.initialPassword ?? newPassword();
    let authId: string;
    try {
      authId = (await auth.createUser({ email: loginEmailFor(mobile), password })).id;
    } catch (err) {
      if (err instanceof AuthApiError && err.code === "email_exists") {
        throw new PlatformError(
          "conflict",
          `An auth account for ${mobile} already exists without an app user; delete it in Supabase first`,
        );
      }
      throw err;
    }

    try {
      await withAdminTx(scope(clinic.id, authId), async (tx, ctx) => {
        await repo.insertUser(tx, {
          id: authId,
          fullName,
          mobileE164: mobile,
          email: input.email ?? null,
          mustChangePassword: !input.initialPassword,
        });
        await repo.insertStaffMemberships(tx, clinic.id, authId, roles);
        await recordAudit(tx, ctx, {
          action: "user.created",
          entityType: "user",
          entityId: authId,
          after: { roles, mustChangePassword: !input.initialPassword },
        });
        await refreshSetupStatus(tx, ctx);
      });
    } catch (err) {
      const compensated = await auth.deleteUser(authId).then(
        () => true,
        () => false,
      );
      if (!compensated) {
        throw new PlatformError(
          "partial",
          `Provisioning failed and auth user ${authId} could not be removed; delete it in Supabase`,
        );
      }
      throw mapDbError(err, {
        users_mobile_e164_unique: () => mobileRegistered(mobile),
        clinic_memberships_one_receptionist: () => receptionistTaken(clinic.code),
      });
    }
    return { userId: authId, mobile, tempPassword: password };
  }

  async function addRole(input: { mobile: string; role: Role }): Promise<{ changed: boolean }> {
    const r = await resolveUser(input.mobile);
    const clinic = needClinic(r);
    if (r.user.status === "deactivated") {
      throw new PlatformError("conflict", `User ${r.mobile} is deactivated`);
    }
    const active = r.memberships.filter((m) => m.status === "active").map((m) => m.role);
    if (active.includes(input.role)) {
      return { changed: false };
    }
    const next = [...active, input.role];
    if (!isAllowedRoleSet(next)) {
      throw new PlatformError("invalid", `Role set [${next.join(", ")}] is not allowed`);
    }
    const previous = r.memberships.some((m) => m.role === input.role); // a deactivated row exists
    try {
      await withAdminTx(scope(clinic.id), async (tx, ctx) => {
        if (previous) {
          await repo.setMembershipsStatus(tx, clinic.id, r.user.id, "active", input.role);
        } else {
          await repo.insertStaffMemberships(tx, clinic.id, r.user.id, [input.role]);
        }
        await recordAudit(tx, ctx, {
          action: "user.role_added",
          entityType: "user",
          entityId: r.user.id,
          before: { roles: active },
          after: { roles: next },
        });
        await refreshSetupStatus(tx, ctx);
      });
    } catch (err) {
      throw mapDbError(err, {
        clinic_memberships_one_receptionist: () => receptionistTaken(clinic.code),
      });
    }
    return { changed: true };
  }

  /**
   * New temporary password + `must_change_password = true`. The GoTrue call is last inside the
   * transaction: if it fails the DB change rolls back, so the flag is never set without the
   * password having changed. Access tokens issued before the reset stop working at once (the user
   * signs in again with the temporary password); refresh tokens die with the password change.
   */
  async function resetPassword(input: { mobile: string }): Promise<{ tempPassword: string }> {
    const r = await resolveUser(input.mobile);
    const clinic = needClinic(r);
    if (r.user.status === "deactivated") {
      throw new PlatformError("conflict", `User ${r.mobile} is deactivated`);
    }
    const password = newPassword();
    await withAdminTx(scope(clinic.id, r.user.id), async (tx, ctx) => {
      await repo.updateUser(tx, r.user.id, { mustChangePassword: true });
      await repo.revokeUserTokens(tx, r.user.id);
      await recordAudit(tx, ctx, {
        action: "user.password_reset",
        entityType: "user",
        entityId: r.user.id,
        before: { mustChangePassword: r.user.mustChangePassword },
        after: { mustChangePassword: true },
      });
      await auth.updateUser(r.user.id, { password });
    });
    return { tempPassword: password };
  }

  /**
   * The DB change commits first, so access is blocked immediately (the pipeline checks status on
   * every request) even if the GoTrue ban fails. Safe to re-run.
   */
  async function deactivateUser(input: { mobile: string }): Promise<{ changed: boolean }> {
    const r = await resolveUser(input.mobile);
    const clinic = needClinic(r);
    const changed = r.user.status === "active";
    if (changed) {
      await withAdminTx(scope(clinic.id, r.user.id), async (tx, ctx) => {
        await repo.updateUser(tx, r.user.id, { status: "deactivated", deactivatedAt: new Date() });
        await repo.setMembershipsStatus(tx, clinic.id, r.user.id, "deactivated");
        await recordAudit(tx, ctx, {
          action: "user.deactivated",
          entityType: "user",
          entityId: r.user.id,
          before: { status: "active" },
          after: { status: "deactivated" },
        });
        await refreshSetupStatus(tx, ctx);
      });
    }
    await followUp(
      () => auth.updateUser(r.user.id, { banDuration: BAN_FOREVER }),
      "the sign-in ban",
    );
    return { changed };
  }

  async function reactivateUser(input: { mobile: string }): Promise<{ changed: boolean }> {
    const r = await resolveUser(input.mobile);
    const clinic = needClinic(r);
    const changed = r.user.status === "deactivated";
    if (changed) {
      try {
        await withAdminTx(scope(clinic.id, r.user.id), async (tx, ctx) => {
          await repo.updateUser(tx, r.user.id, { status: "active", deactivatedAt: null });
          await repo.setMembershipsStatus(tx, clinic.id, r.user.id, "active");
          await recordAudit(tx, ctx, {
            action: "user.reactivated",
            entityType: "user",
            entityId: r.user.id,
            before: { status: "deactivated" },
            after: { status: "active" },
          });
          await refreshSetupStatus(tx, ctx);
        });
      } catch (err) {
        throw mapDbError(err, {
          clinic_memberships_one_receptionist: () => receptionistTaken(clinic.code, "another"),
        });
      }
    }
    await followUp(
      () => auth.updateUser(r.user.id, { banDuration: "none" }),
      "lifting the sign-in ban",
    );
    return { changed };
  }

  return { createUser, addRole, resetPassword, deactivateUser, reactivateUser };
}
