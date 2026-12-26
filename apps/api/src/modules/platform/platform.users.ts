import { isAllowedRoleSet, type Role } from "@oneswasth/shared";
import { withAdminTx } from "../../db/with-admin-tx";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { mapDbError } from "../../lib/db-errors";
import { recordAudit } from "../audit";
import { refreshFlags } from "../calendar";
import { clinicDateOf, refreshSetupStatus } from "../clinic";
import { PlatformError, receptionistTaken } from "./platform.errors";
import { needClinic, type PlatformCtx, resolveUser } from "./platform.lookup";
import { createUser, type NewUser } from "./platform.provisioning";
import * as repo from "./platform.repo";

const BAN_FOREVER = "876000h"; // ~100 years; GoTrue has no "permanent"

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
 * What follows in the clinic when someone starts or stops working there. The first step locks the
 * clinic row, so no booking slips past the second.
 */
async function refreshClinic(tx: Tx, ctx: ClinicCtx): Promise<void> {
  await refreshSetupStatus(tx, ctx);
  await refreshFlags(tx, ctx, { today: await clinicDateOf(tx, ctx.clinicId) });
}

async function addRole(
  { scope }: PlatformCtx,
  input: { mobile: string; role: Role },
): Promise<{ changed: boolean }> {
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
      await refreshClinic(tx, ctx);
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
async function resetPassword(
  { auth, scope, newPassword }: PlatformCtx,
  input: { mobile: string },
): Promise<{ tempPassword: string }> {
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
async function deactivateUser(
  { auth, scope }: PlatformCtx,
  input: { mobile: string },
): Promise<{ changed: boolean }> {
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
      await refreshClinic(tx, ctx);
    });
  }
  await followUp(() => auth.updateUser(r.user.id, { banDuration: BAN_FOREVER }), "the sign-in ban");
  return { changed };
}

async function reactivateUser(
  { auth, scope }: PlatformCtx,
  input: { mobile: string },
): Promise<{ changed: boolean }> {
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
        await refreshClinic(tx, ctx);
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

type ByMobile = { mobile: string };

export const createUsers = (ctx: PlatformCtx) => ({
  createUser: (input: NewUser) => createUser(ctx, input),
  addRole: (input: ByMobile & { role: Role }) => addRole(ctx, input),
  resetPassword: (input: ByMobile) => resetPassword(ctx, input),
  deactivateUser: (input: ByMobile) => deactivateUser(ctx, input),
  reactivateUser: (input: ByMobile) => reactivateUser(ctx, input),
});
