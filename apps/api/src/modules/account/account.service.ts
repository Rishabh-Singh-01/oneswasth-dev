import {
  type ChangePasswordRequest,
  type Language,
  type MeResponse,
  type Role,
  sortRoles,
} from "@oneswasth/shared";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { AuthApiError, type AuthClient } from "../../lib/supabase-auth";
import type { AuthSummary } from "../../plugins/auth";
import { recordAudit } from "../audit";
import * as repo from "./account.repo";

/** The user-level GoTrue calls the account routes need (publishable key; no admin calls). */
export type AccountAuth = Pick<AuthClient, "updatePassword" | "logout">;

/** `GET /v1/me`, built from what the auth pipeline already loaded. No further queries. */
export function toMeResponse(
  auth: AuthSummary,
  roles: readonly Role[],
  language: Language = auth.user.preferredLanguage,
): MeResponse {
  const { user, clinic } = auth;
  return {
    user: {
      id: user.id,
      fullName: user.fullName,
      mobileE164: user.mobileE164,
      ...(user.email ? { email: user.email } : {}),
      preferredLanguage: language,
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

export async function updateLanguage(
  ctx: ClinicCtx,
  auth: AuthSummary,
  language: Language,
): Promise<MeResponse> {
  if (language !== auth.user.preferredLanguage) {
    await withClinicTx(ctx, async (tx) => {
      await repo.setPreferredLanguage(tx, auth.user.id, language);
      await recordAudit(tx, ctx, {
        action: "user.updated",
        entityType: "user",
        entityId: auth.user.id,
        before: { preferredLanguage: auth.user.preferredLanguage },
        after: { preferredLanguage: language },
      });
    });
  }
  return toMeResponse(auth, ctx.roles, language);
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
