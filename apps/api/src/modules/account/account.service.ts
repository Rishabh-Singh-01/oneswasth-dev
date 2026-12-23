import {
  type ChangePasswordRequest,
  type Language,
  type MeResponse,
  type Role,
  sortRoles,
  type UpdateMeRequest,
} from "@oneswasth/shared";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { definedFields } from "../../lib/service-utils";
import { AuthApiError, type AuthClient } from "../../lib/supabase-auth";
import type { AuthSummary } from "../../plugins/auth";
import { recordAudit } from "../audit";
import * as repo from "./account.repo";

/** The user-level GoTrue calls the account routes need (publishable key; no admin calls). */
export type AccountAuth = Pick<AuthClient, "updatePassword" | "logout">;

/** Own fields just changed, which the auth context loaded earlier in the request does not have yet. */
type OwnChanges = { preferredLanguage?: Language; fullName?: string; email?: string };

/** `GET /v1/me`, built from what the auth pipeline already loaded. No further queries. */
export function toMeResponse(
  auth: AuthSummary,
  roles: readonly Role[],
  changes: OwnChanges = {},
): MeResponse {
  const { clinic } = auth;
  const user = { ...auth.user, ...definedFields(changes) };
  return {
    user: {
      id: user.id,
      fullName: user.fullName,
      mobileE164: user.mobileE164,
      ...(user.email ? { email: user.email } : {}),
      preferredLanguage: user.preferredLanguage,
      mustChangePassword: user.mustChangePassword,
    },
    roles: sortRoles(roles),
    clinic: {
      id: clinic.id,
      code: clinic.code,
      name: clinic.name,
      timezone: clinic.timezone,
      access: clinic.access,
    },
  };
}

/**
 * Update the caller's own language, name and/or email. The audit row keeps the language value but
 * only the *names* of the name and email fields that changed, never their values (user data).
 * The language alone can be changed while the password must change or the clinic is closed; any
 * other field is refused then, with the same codes as the pipeline.
 */
export async function updateMe(
  ctx: ClinicCtx,
  auth: AuthSummary,
  body: UpdateMeRequest,
): Promise<MeResponse> {
  if (body.fullName !== undefined || body.email !== undefined) {
    if (auth.user.mustChangePassword) {
      throw new AppError("password_change_required");
    }
    if (auth.clinic.access !== "active") {
      throw new AppError("clinic_inactive");
    }
  }
  // DOM-NAME-1: one fullName, whitespace collapsed (the schema has already trimmed it).
  const next = definedFields({
    ...body,
    ...(body.fullName ? { fullName: body.fullName.replace(/\s+/g, " ") } : {}),
  });
  const changes = Object.fromEntries(
    Object.entries(next).filter(([k, v]) => auth.user[k as keyof typeof auth.user] !== v),
  ) as OwnChanges;
  if (Object.keys(changes).length > 0) {
    const personal = (["fullName", "email"] as const).filter((k) => k in changes);
    await withClinicTx(ctx, async (tx) => {
      await repo.updateOwnProfile(tx, auth.user.id, changes);
      await recordAudit(tx, ctx, {
        action: "user.updated",
        entityType: "user",
        entityId: auth.user.id,
        ...(changes.preferredLanguage
          ? { before: { preferredLanguage: auth.user.preferredLanguage } }
          : {}),
        after: {
          ...(changes.preferredLanguage ? { preferredLanguage: changes.preferredLanguage } : {}),
          ...(personal.length ? { changedFields: personal } : {}),
        },
      });
    });
  }
  return toMeResponse(auth, ctx.roles, changes);
}

/**
 * Steps 2-3 of the change-password flow, both against GoTrue (the DB step is `markPasswordChanged`):
 *  2. set the new password with the caller's own access token; GoTrue verifies the current
 *     password in the same call (one atomic check, no throwaway session);
 *  3. revoke the caller's other sessions.
 */
export async function changePasswordInAuth(
  authClient: AccountAuth,
  input: { accessToken: string; body: ChangePasswordRequest },
): Promise<void> {
  const { body, accessToken } = input;

  try {
    await authClient.updatePassword(accessToken, body.newPassword, body.currentPassword);
  } catch (err) {
    throw mapAuthError(err, {
      current_password_invalid: () => new AppError("current_password_incorrect"),
      weak_password: () => new AppError("weak_password"),
      same_password: () =>
        new AppError("validation_failed", { detail: "New password must differ" }),
    });
  }

  // Fail closed: if the other sessions cannot be revoked, the request fails and the flag stays
  // set (see markPasswordChanged), so "success" always means the old sessions are gone. This ends
  // their refresh tokens; `markPasswordChanged` also sets `tokens_valid_after`, which makes the
  // pipeline refuse their access tokens at once instead of after the 1 h expiry.
  await authClient.logout(accessToken, "others");
}

/**
 * Step 4: clear `must_change_password`, revoke access tokens issued so far
 * (`tokens_valid_after = now()`) and audit it, in one transaction.
 *
 * Safe failure mode: if anything before this commit fails after the password was already changed
 * in GoTrue, the flag stays set. The user is asked to change the password again and can enter the
 * password they just chose as the "current" one, so nobody is locked out and nothing is lost.
 */
export async function markPasswordChanged(ctx: ClinicCtx, auth: AuthSummary): Promise<void> {
  await withClinicTx(ctx, async (tx) => {
    await repo.clearMustChangePassword(tx, auth.user.id);
    await recordAudit(tx, ctx, {
      action: "user.password_changed",
      entityType: "user",
      entityId: auth.user.id,
      before: { mustChangePassword: auth.user.mustChangePassword },
      after: { mustChangePassword: false },
    });
  });
}

/** Known GoTrue error codes become API problems; anything else is rethrown (-> 500, logged). */
function mapAuthError(err: unknown, known: Record<string, () => AppError>): unknown {
  if (err instanceof AuthApiError) {
    const mapped = known[err.code];
    if (mapped) {
      return mapped();
    }
    if (err.code === "user_banned") {
      return new AppError("account_deactivated");
    }
    if (err.status === 429) {
      return new AppError("rate_limited");
    }
  }
  return err;
}
