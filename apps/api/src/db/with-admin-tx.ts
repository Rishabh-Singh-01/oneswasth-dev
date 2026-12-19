import { type Tx, withClinicTx } from "./with-clinic-tx";

/**
 * Transaction for platform support work (the CLI and `modules/platform`). It is the same code path
 * as the API, as `app_api` with RLS enforced; there is no BYPASSRLS role. Audit rows get
 * `actor_kind = platform_admin`. Pass `userId` when the work must also act on one user's own rows
 * (RLS lets a user write only their own `users` row).
 *
 * Restricted by depcruise (`admin-tx-cli-only`): only `modules/platform/**`, `cli/**` and tests.
 */
export function withAdminTx<T>(
  scope: { clinicId: string; userId?: string; requestId?: string },
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return withClinicTx(
    {
      clinicId: scope.clinicId,
      userId: scope.userId ?? null,
      roles: [],
      actorKind: "platform_admin",
      ...(scope.requestId ? { requestId: scope.requestId } : {}),
    },
    fn,
  );
}
