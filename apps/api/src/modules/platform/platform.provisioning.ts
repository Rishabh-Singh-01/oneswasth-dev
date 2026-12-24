import { isAllowedRoleSet, loginEmailFor, type MobileE164, type Role } from "@oneswasth/shared";
import { withAdminLookupTx, withAdminTx } from "../../db/with-admin-tx";
import { mapDbError } from "../../lib/db-errors";
import { AuthApiError } from "../../lib/supabase-auth";
import { recordAudit } from "../audit";
import { refreshSetupStatus } from "../clinic";
import { PlatformError, receptionistTaken } from "./platform.errors";
import { parseInput, UserInput } from "./platform.input";
import { type AdminAuth, clinicByCode, mobileOrThrow, type PlatformCtx } from "./platform.lookup";
import * as repo from "./platform.repo";

export type NewUser = {
  clinicCode: string;
  fullName: string;
  mobile: string;
  roles: Role[];
  email?: string;
  initialPassword?: string;
};
type Clinic = Awaited<ReturnType<typeof clinicByCode>>;

const mobileRegistered = (mobile: string) =>
  new PlatformError("conflict", `Mobile ${mobile} is already registered`, "mobile_registered");

function parseNewUser(input: NewUser) {
  const mobile = mobileOrThrow(input.mobile);
  const roles = [...new Set(input.roles)];
  if (!isAllowedRoleSet(roles)) {
    throw new PlatformError("invalid", `Role set [${roles.join(", ")}] is not allowed`);
  }
  return { mobile, roles, fullName: parseInput(UserInput, input).fullName };
}

/** The clear refusals, before anything is created. The database constraints still decide. */
async function assertFree(
  { scope }: PlatformCtx,
  clinic: Clinic,
  { mobile, roles }: { mobile: string; roles: Role[] },
): Promise<void> {
  if (await withAdminLookupTx({ mobile }, (tx) => repo.userByMobile(tx, mobile))) {
    throw mobileRegistered(mobile);
  }
  if (!roles.includes("receptionist")) {
    return;
  }
  if (await withAdminTx(scope(clinic.id), (tx) => repo.activeReceptionist(tx, clinic.id))) {
    throw receptionistTaken(clinic.code);
  }
}

async function createAuthUser(
  auth: AdminAuth,
  mobile: MobileE164,
  password: string,
): Promise<string> {
  try {
    return (await auth.createUser({ email: loginEmailFor(mobile), password })).id;
  } catch (err) {
    if (err instanceof AuthApiError && err.code === "email_exists") {
      throw new PlatformError(
        "conflict",
        `An auth account for ${mobile} already exists without an app user; delete it in Supabase first`,
      );
    }
    throw err;
  }
}

/** Undoes `createAuthUser` after the database step failed. */
async function removeAuthUser(auth: AdminAuth, authId: string): Promise<void> {
  try {
    await auth.deleteUser(authId);
  } catch {
    throw new PlatformError(
      "partial",
      `Provisioning failed and auth user ${authId} could not be removed; delete it in Supabase`,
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
export async function createUser(
  ctx: PlatformCtx,
  input: NewUser,
): Promise<{ userId: string; mobile: MobileE164; tempPassword: string }> {
  const { mobile, roles, fullName } = parseNewUser(input);
  const clinic = await clinicByCode(input.clinicCode);
  await assertFree(ctx, clinic, { mobile, roles });

  const password = input.initialPassword ?? ctx.newPassword();
  const authId = await createAuthUser(ctx.auth, mobile, password);
  const mustChangePassword = !input.initialPassword;
  try {
    await withAdminTx(ctx.scope(clinic.id, authId), async (tx, auditCtx) => {
      await repo.insertUser(tx, {
        id: authId,
        fullName,
        mobileE164: mobile,
        email: input.email ?? null,
        mustChangePassword,
      });
      await repo.insertStaffMemberships(tx, clinic.id, authId, roles);
      await recordAudit(tx, auditCtx, {
        action: "user.created",
        entityType: "user",
        entityId: authId,
        after: { roles, mustChangePassword },
      });
      await refreshSetupStatus(tx, auditCtx);
    });
  } catch (err) {
    await removeAuthUser(ctx.auth, authId);
    throw mapDbError(err, {
      users_mobile_e164_unique: () => mobileRegistered(mobile),
      clinic_memberships_one_receptionist: () => receptionistTaken(clinic.code),
    });
  }
  return { userId: authId, mobile, tempPassword: password };
}
