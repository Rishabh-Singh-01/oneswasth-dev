import { generateTempPassword } from "../../lib/temp-password";
import { createClinics } from "./platform.clinics";
import { createDocumentSupport } from "./platform.documents";
import type { AdminAuth, PlatformCtx } from "./platform.lookup";
import { createUsers } from "./platform.users";

export type { AdminAuth };

export type PlatformDeps = {
  auth: AdminAuth;
  /** One per CLI run (`cli-<uuid>`); stored on every audit row. */
  requestId?: string;
  generatePassword?: () => string;
};

/**
 * Support-tooling services behind the admin CLI. No HTTP routes. Every DB write runs through
 * `withAdminTx` (actor `platform_admin`, RLS enforced) and writes its audit event in the same
 * transaction. GoTrue calls are ordered so a failure leaves a safe, re-runnable state.
 *
 * Clinics are in `platform.clinics.ts`, users in `platform.users.ts`, left-over document files in
 * `platform.documents.ts`, shared lookups in `platform.lookup.ts`.
 */
export function createPlatform(deps: PlatformDeps) {
  const ctx: PlatformCtx = {
    auth: deps.auth,
    scope: (clinicId, userId) => ({
      clinicId,
      ...(userId ? { userId } : {}),
      ...(deps.requestId ? { requestId: deps.requestId } : {}),
    }),
    newPassword: deps.generatePassword ?? generateTempPassword,
  };
  return { ...createClinics(ctx), ...createUsers(ctx), ...createDocumentSupport(ctx) };
}

export type Platform = ReturnType<typeof createPlatform>;
