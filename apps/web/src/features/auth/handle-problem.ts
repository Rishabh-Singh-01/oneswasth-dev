import { ApiError } from "../../lib/api/client";
import type { LogoutReason } from "./logout";

export type ProblemDeps = {
  logout: (reason?: LogoutReason) => void;
  navigate: (to: string, opts?: { replace?: boolean }) => void;
  refreshMe: () => void;
};

/**
 * One place that turns the pipeline's problem codes into app-level reactions (ADR §2). Runs for
 * every failed query and mutation. `isMeQuery` is true for the `/v1/me` query, where a bare
 * `forbidden` means the account has no membership any more.
 */
export function routeProblem(
  error: unknown,
  ctx: { isMeQuery?: boolean },
  deps: ProblemDeps,
): void {
  if (!(error instanceof ApiError)) {
    return;
  }
  switch (error.code) {
    case "unauthorized":
      deps.logout("expired");
      return;
    case "account_deactivated":
      deps.logout("deactivated");
      return;
    case "forbidden":
      if (ctx.isMeQuery) {
        deps.logout("deactivated");
      }
      return;
    case "password_change_required":
      deps.refreshMe();
      deps.navigate("/change-password", { replace: true });
      return;
    case "clinic_inactive":
      deps.refreshMe();
      deps.navigate("/inactive", { replace: true });
      return;
    default:
      return;
  }
}
