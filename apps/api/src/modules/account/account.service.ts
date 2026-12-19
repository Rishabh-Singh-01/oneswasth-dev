import {
  type ChangePasswordRequest,
  type Language,
  loginEmailFor,
  type MeResponse,
  type Role,
  sortRoles,
} from "@oneswasth/shared";
import type { FastifyBaseLogger } from "fastify";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { AuthApiError, type AuthClient } from "../../lib/supabase-auth";
import type { AuthSummary } from "../../plugins/auth";
import { recordAudit } from "../audit";
import * as repo from "./account.repo";

/** The user-level GoTrue calls the account routes need (publishable key; no admin calls). */
export type AccountAuth = Pick<AuthClient, "passwordGrant" | "updatePassword" | "logout">;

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
 * Steps 2-4 of the change-password flow, all against GoTrue (the DB step is `markPasswordChanged`):
 *  2. verify the current password with a password grant, then discard the session it created;
 *  3. set the new password with the caller's own access token;
 *  4. revoke the caller's other sessions.
 * The caller's mobile comes from the verified membership, never from the request.
 */
export async function changePasswordInAuth(
  authClient: AccountAuth,
  input: {
    mobileE164: string;
    accessToken: string;
    body: ChangePasswordRequest;
    log: FastifyBaseLogger;
  },
): Promise<void> {
  const { body, accessToken, log } = input;

  try {
    const session = await authClient.passwordGrant(
      loginEmailFor(input.mobileE164),
      body.currentPassword,
    );
    // The grant opened a throwaway session; close it. Best effort: it expires on its own.
    await authClient.logout(session.accessToken, "local").catch((e) => {
      log.warn({ code: (e as AuthApiError).code }, "could not close verification session");
    });
  } catch (err) {
    throw mapAuthError(err, {
      invalid_credentials: () => new AppError("current_password_incorrect"),
    });
  }

  try {
    await authClient.updatePassword(accessToken, body.newPassword);
  } catch (err) {
    throw mapAuthError(err, {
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
 * Step 5: clear `must_change_password`, revoke access tokens issued so far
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
    if (mapped) return mapped();
    if (err.code === "user_banned") return new AppError("account_deactivated");
    if (err.status === 429) return new AppError("rate_limited");
  }
  return err;
}
