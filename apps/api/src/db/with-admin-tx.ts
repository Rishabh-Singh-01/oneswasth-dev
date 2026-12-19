import { sql } from "drizzle-orm";
import { getDb } from "./client";
import { type ClinicCtx, type Tx, withClinicTx } from "./with-clinic-tx";

/**
 * Transactions for platform support work (the CLI and `modules/platform`). Same code path as the
 * API: `app_api` with RLS enforced; there is no BYPASSRLS role. Restricted by depcruise
 * (`admin-tx-cli-only`): only `modules/platform/**`, `cli/**` and tests may import this file.
 */

/**
 * Work on one clinic. `userId` sets the user context too, which RLS needs to write that user's own
 * `users` row. `fn` also receives the context to pass to `recordAudit`: the actor is the platform
 * admin, so its `userId` is null even when the transaction acts on a user's row.
 */
export function withAdminTx<T>(
  scope: { clinicId: string; userId?: string; requestId?: string },
  fn: (tx: Tx, auditCtx: ClinicCtx) => Promise<T>,
): Promise<T> {
  const auditCtx: ClinicCtx = {
    clinicId: scope.clinicId,
    userId: null,
    roles: [],
    actorKind: "platform_admin",
    ...(scope.requestId ? { requestId: scope.requestId } : {}),
  };
  return withClinicTx({ ...auditCtx, userId: scope.userId ?? null }, (tx) => fn(tx, auditCtx));
}

/**
 * Read-only directory lookup, before the clinic is known: find a clinic by its code, a user by
 * their mobile number, or (with `userId`) a user's own memberships and clinic. Each setting makes
 * exactly one matching row visible (see 0003_platform_lookup.sql). Do not write in this tx.
 */
export function withAdminLookupTx<T>(
  scope: { clinicCode?: string; mobile?: string; userId?: string },
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return getDb().transaction(async (tx) => {
    if (scope.clinicCode) {
      await tx.execute(sql`select set_config('app.lookup_clinic_code', ${scope.clinicCode}, true)`);
    }
    if (scope.mobile) {
      await tx.execute(sql`select set_config('app.lookup_mobile', ${scope.mobile}, true)`);
    }
    if (scope.userId) {
      await tx.execute(sql`select set_config('app.user_id', ${scope.userId}, true)`);
    }
    return fn(tx);
  });
}
