import {
  isAllowedRoleSet,
  loginEmailFor,
  type MobileE164,
  NewPassword,
  newId,
  normalizeIndianMobile,
  type Role,
} from "@oneswasth/shared";
import { z } from "zod";
import { withAdminLookupTx, withAdminTx } from "../../db/with-admin-tx";
import { AuthApiError, type AuthClient } from "../../lib/supabase-auth";
import { generateTempPassword } from "../../lib/temp-password";
import { recordAudit } from "../audit";
import { PlatformError, uniqueViolation } from "./platform.errors";
import * as repo from "./platform.repo";

/** The GoTrue admin calls provisioning needs. A narrow seam so tests can wrap it. */
export type AdminAuth = Pick<
  AuthClient["admin"],
  "createUser" | "updateUser" | "deleteUser" | "getUser"
>;

export type PlatformDeps = {
  auth: AdminAuth;
  /** One per CLI run (`cli-<uuid>`); stored on every audit row. */
  requestId?: string;
  generatePassword?: () => string;
};

const CLINIC_CODE = /^[a-z0-9][a-z0-9-]{2,31}$/;
const BAN_FOREVER = "876000h"; // ~100 years; GoTrue has no "permanent"
const nonBlank = (label: string, v: string, max = 120): string => {
  const t = v.trim();
  if (!t || t.length > max)
    throw new PlatformError("invalid", `${label} must be 1-${max} characters`);
  return t;
};

/**
 * Support-tooling services behind the admin CLI. No HTTP routes. Every DB write runs through
 * `withAdminTx` (actor `platform_admin`, RLS enforced) and writes its audit event in the same
 * transaction. GoTrue calls are ordered so a failure leaves a safe, re-runnable state.
 */
export function createPlatform(deps: PlatformDeps) {
  const { auth } = deps;
  const requestId = deps.requestId;
  const scope = (clinicId: string, userId?: string) => ({
    clinicId,
    ...(userId ? { userId } : {}),
    ...(requestId ? { requestId } : {}),
  });
  const newPassword = deps.generatePassword ?? generateTempPassword;

  // ---- lookups ---------------------------------------------------------------------------------

  async function clinicByCode(code: string) {
    const clinic = await withAdminLookupTx({ clinicCode: code }, (tx) =>
      repo.clinicByCode(tx, code),
    );
    if (!clinic) throw new PlatformError("not_found", `No clinic with code "${code}"`);
    return clinic;
  }

  function mobileOrThrow(input: string): MobileE164 {
    const m = normalizeIndianMobile(input);
    if (!m) throw new PlatformError("invalid", `"${input}" is not a valid Indian mobile number`);
    return m;
  }

  /** A user, their single clinic (if any) and all their membership rows, found by mobile. */
  async function resolveUser(mobileInput: string) {
    const mobile = mobileOrThrow(mobileInput);
    const user = await withAdminLookupTx({ mobile }, (tx) => repo.userByMobile(tx, mobile));
    if (!user) throw new PlatformError("not_found", `No user with mobile ${mobile}`);
    const rows = await withAdminLookupTx({ userId: user.id }, (tx) =>
      repo.membershipsWithClinic(tx, user.id),
    );
    const clinics = [...new Map(rows.map((r) => [r.clinicId, r.clinicCode])).entries()];
    if (clinics.length > 1) {
      throw new PlatformError(
        "conflict",
        `User ${user.id} belongs to more than one clinic; fix the data first`,
      );
    }
    const clinic = clinics[0] ? { id: clinics[0][0], code: clinics[0][1] } : null;
    return { user, mobile, clinic, memberships: rows };
  }

  const needClinic = (r: Awaited<ReturnType<typeof resolveUser>>) => {
    if (!r.clinic) throw new PlatformError("conflict", `User ${r.mobile} has no clinic membership`);
    return r.clinic;
  };

  // ---- clinics ---------------------------------------------------------------------------------

  async function createClinic(input: {
    id?: string;
    code: string;
    name: string;
    timezone?: string;
    address?: string;
    primaryPhone?: string;
    email?: string;
  }): Promise<{ id: string; created: boolean }> {
    if (!CLINIC_CODE.test(input.code)) {
      throw new PlatformError(
        "invalid",
        "Clinic code must be 3-32 chars: a-z, 0-9 and '-', starting with a letter or digit",
      );
    }
    const name = nonBlank("Clinic name", input.name);
    if (input.email && !z.email().safeParse(input.email).success) {
      throw new PlatformError("invalid", "Clinic email is not a valid address");
    }
    const timezone = input.timezone ?? "Asia/Kolkata";
    try {
      new Intl.DateTimeFormat("en", { timeZone: timezone });
    } catch {
      throw new PlatformError("invalid", `"${timezone}" is not a valid IANA timezone`);
    }
    const id = input.id ?? newId();
    try {
      return await withAdminTx(scope(id), async (tx, ctx) => {
        const inserted = await repo.insertClinic(tx, {
          id,
          code: input.code,
          name,
          timezone,
          address: input.address ?? null,
          primaryPhone: input.primaryPhone ?? null,
          email: input.email ?? null,
        });
        if (!inserted) {
          const existing = await repo.clinicById(tx, id);
          if (existing?.code !== input.code) {
            throw new PlatformError(
              "conflict",
              `Clinic id ${id} is already used by another clinic`,
            );
          }
          return { id, created: false };
        }
        await recordAudit(tx, ctx, {
          action: "clinic.created",
          entityType: "clinic",
          entityId: id,
          after: {
            code: input.code,
            name,
            timezone,
            subscriptionStatus: "inactive",
            setupStatus: "setup_incomplete",
          },
        });
        return { id, created: true };
      });
    } catch (err) {
      if (uniqueViolation(err) === "clinics_code_unique") {
        throw new PlatformError("conflict", `Clinic code "${input.code}" is already taken`);
      }
      throw err;
    }
  }

  async function changeClinic<T>(
    code: string,
    fn: (
      tx: Parameters<Parameters<typeof withAdminTx>[1]>[0],
      ctx: Parameters<Parameters<typeof withAdminTx>[1]>[1],
      clinic: NonNullable<Awaited<ReturnType<typeof repo.lockClinic>>>,
    ) => Promise<T>,
  ): Promise<T> {
    const { id } = await clinicByCode(code);
    return withAdminTx(scope(id), async (tx, ctx) => {
      const clinic = await repo.lockClinic(tx, id);
      if (!clinic) throw new PlatformError("not_found", `No clinic with code "${code}"`);
      return fn(tx, ctx, clinic);
    });
  }

  const setSubscription = (input: { clinicCode: string; status: "active" | "inactive" }) =>
    changeClinic(input.clinicCode, async (tx, ctx, clinic) => {
      if (clinic.subscriptionStatus === input.status) return { changed: false };
      await repo.updateClinic(tx, clinic.id, { subscriptionStatus: input.status });
      await recordAudit(tx, ctx, {
        action: "clinic.subscription_changed",
        entityType: "clinic",
        entityId: clinic.id,
        before: { subscriptionStatus: clinic.subscriptionStatus },
        after: { subscriptionStatus: input.status },
      });
      return { changed: true };
    });

  const suspend = (input: { clinicCode: string; reason: string }) =>
    changeClinic(input.clinicCode, async (tx, ctx, clinic) => {
      const reason = nonBlank("Suspension reason", input.reason, 500);
      if (clinic.suspendedAt)
        throw new PlatformError("conflict", `Clinic "${input.clinicCode}" is already suspended`);
      const now = new Date();
      await repo.updateClinic(tx, clinic.id, { suspendedAt: now, suspensionReason: reason });
      await recordAudit(tx, ctx, {
        action: "clinic.suspended",
        entityType: "clinic",
        entityId: clinic.id,
        before: { suspendedAt: null, suspensionReason: null },
        after: { suspendedAt: now.toISOString(), suspensionReason: reason },
      });
      return { changed: true };
    });

  const reinstate = (input: { clinicCode: string }) =>
    changeClinic(input.clinicCode, async (tx, ctx, clinic) => {
      if (!clinic.suspendedAt) return { changed: false };
      await repo.updateClinic(tx, clinic.id, { suspendedAt: null, suspensionReason: null });
      await recordAudit(tx, ctx, {
        action: "clinic.reinstated",
        entityType: "clinic",
        entityId: clinic.id,
        before: {
          suspendedAt: clinic.suspendedAt.toISOString(),
          suspensionReason: clinic.suspensionReason,
        },
        after: { suspendedAt: null, suspensionReason: null },
      });
      return { changed: true };
    });

  // ---- users -----------------------------------------------------------------------------------

  /**
   * Create the GoTrue user, then the app rows in one transaction. If the DB step fails the GoTrue
   * user is deleted again, so a failed provisioning leaves nothing behind.
   * `initialPassword` (dev seed and test fixtures only; the CLI never exposes it) sets a known
   * password and `must_change_password = false`. Otherwise a temp password is generated and the
   * user must change it at first login.
   */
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
    const fullName = nonBlank("Full name", input.fullName);
    if (input.email && !z.email().safeParse(input.email).success) {
      throw new PlatformError("invalid", "Email is not a valid address");
    }
    if (input.initialPassword && !NewPassword.safeParse(input.initialPassword).success) {
      throw new PlatformError("invalid", "initialPassword does not meet the password policy");
    }

    const clinic = await clinicByCode(input.clinicCode);
    const existing = await withAdminLookupTx({ mobile }, (tx) => repo.userByMobile(tx, mobile));
    if (existing)
      throw new PlatformError(
        "conflict",
        `Mobile ${mobile} is already registered`,
        "mobile_registered",
      );
    if (roles.includes("receptionist")) {
      const taken = await withAdminTx(scope(clinic.id), (tx) =>
        repo.activeReceptionist(tx, clinic.id),
      );
      if (taken)
        throw new PlatformError(
          "conflict",
          `Clinic "${clinic.code}" already has an active receptionist`,
        );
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
        await repo.insertMemberships(
          tx,
          roles.map((role) => ({ id: newId(), clinicId: clinic.id, userId: authId, role })),
        );
        await recordAudit(tx, ctx, {
          action: "user.created",
          entityType: "user",
          entityId: authId,
          after: { roles, mustChangePassword: !input.initialPassword },
        });
      });
    } catch (err) {
      const compensated = await auth.deleteUser(authId).then(
        () => true,
        () => false,
      );
      const constraint = uniqueViolation(err);
      if (!compensated) {
        throw new PlatformError(
          "partial",
          `Provisioning failed and auth user ${authId} could not be removed; delete it in Supabase`,
        );
      }
      if (constraint === "users_mobile_e164_unique")
        throw new PlatformError(
          "conflict",
          `Mobile ${mobile} is already registered`,
          "mobile_registered",
        );
      if (constraint === "clinic_memberships_one_receptionist")
        throw new PlatformError(
          "conflict",
          `Clinic "${clinic.code}" already has an active receptionist`,
        );
      throw err;
    }
    return { userId: authId, mobile, tempPassword: password };
  }

  async function addRole(input: { mobile: string; role: Role }): Promise<{ changed: boolean }> {
    const r = await resolveUser(input.mobile);
    const clinic = needClinic(r);
    if (r.user.status === "deactivated")
      throw new PlatformError("conflict", `User ${r.mobile} is deactivated`);
    const active = r.memberships.filter((m) => m.status === "active").map((m) => m.role);
    if (active.includes(input.role)) return { changed: false };
    const next = [...active, input.role];
    if (!isAllowedRoleSet(next)) {
      throw new PlatformError("invalid", `Role set [${next.join(", ")}] is not allowed`);
    }
    const previous = r.memberships.some((m) => m.role === input.role); // a deactivated row exists
    try {
      await withAdminTx(scope(clinic.id), async (tx, ctx) => {
        if (previous)
          await repo.setMembershipsStatus(tx, clinic.id, r.user.id, "active", input.role);
        else
          await repo.insertMemberships(tx, [
            { id: newId(), clinicId: clinic.id, userId: r.user.id, role: input.role },
          ]);
        await recordAudit(tx, ctx, {
          action: "user.role_added",
          entityType: "user",
          entityId: r.user.id,
          before: { roles: active },
          after: { roles: next },
        });
      });
    } catch (err) {
      if (uniqueViolation(err) === "clinic_memberships_one_receptionist") {
        throw new PlatformError(
          "conflict",
          `Clinic "${clinic.code}" already has an active receptionist`,
        );
      }
      throw err;
    }
    return { changed: true };
  }

  /**
   * New temporary password + `must_change_password = true`. The GoTrue call is last inside the
   * transaction: if it fails the DB change rolls back, so the flag is never set without the
   * password having changed. Existing sessions are then limited to the own-account routes.
   */
  async function resetPassword(input: { mobile: string }): Promise<{ tempPassword: string }> {
    const r = await resolveUser(input.mobile);
    const clinic = needClinic(r);
    if (r.user.status === "deactivated")
      throw new PlatformError("conflict", `User ${r.mobile} is deactivated`);
    const password = newPassword();
    await withAdminTx(scope(clinic.id, r.user.id), async (tx, ctx) => {
      await repo.updateUser(tx, r.user.id, { mustChangePassword: true });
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
        });
      } catch (err) {
        if (uniqueViolation(err) === "clinic_memberships_one_receptionist") {
          throw new PlatformError(
            "conflict",
            `Clinic "${clinic.code}" already has another active receptionist`,
          );
        }
        throw err;
      }
    }
    await followUp(
      () => auth.updateUser(r.user.id, { banDuration: "none" }),
      "lifting the sign-in ban",
    );
    return { changed };
  }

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

  // ---- read-only -------------------------------------------------------------------------------

  async function showClinic(input: { clinicCode: string }) {
    const { id } = await clinicByCode(input.clinicCode);
    const { clinic, rows } = await withAdminTx(scope(id), async (tx) => ({
      clinic: await repo.clinicById(tx, id),
      rows: await repo.clinicMembers(tx, id),
    }));
    if (!clinic) throw new PlatformError("not_found", `No clinic with code "${input.clinicCode}"`);
    const byUser = new Map<
      string,
      (typeof rows)[number] & { roles: { role: Role; status: string }[] }
    >();
    for (const r of rows) {
      const m = byUser.get(r.userId) ?? { ...r, roles: [] };
      m.roles.push({ role: r.role, status: r.membershipStatus });
      byUser.set(r.userId, m);
    }
    const order = ["owner", "doctor", "receptionist"];
    const members = [...byUser.values()].map((m) => ({
      ...m,
      roles: m.roles.sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role)),
    }));
    // The app has no FK to auth.users (by design); flag drift here instead.
    const missingAuth: string[] = [];
    for (const m of members) if (!(await auth.getUser(m.userId))) missingAuth.push(m.userId);
    return { clinic, members, missingAuth };
  }

  return {
    createClinic,
    createUser,
    addRole,
    resetPassword,
    setSubscription,
    suspend,
    reinstate,
    deactivateUser,
    reactivateUser,
    showClinic,
  };
}

export type Platform = ReturnType<typeof createPlatform>;
