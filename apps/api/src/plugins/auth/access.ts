import type { Role } from "@oneswasth/shared";

/**
 * Every `/v1` route declares its access in `config.access`; boot fails otherwise, so a route can
 * never be left unprotected by accident. Use the helpers below.
 */
export type RouteAccess =
  | "public"
  | {
      roles: readonly Role[] | "any";
      /** Own-account routes that must work while `must_change_password` is set. */
      allowPasswordChangeRequired?: boolean;
      /** Own-account routes that must work for an inactive or suspended clinic. */
      allowInactiveClinic?: boolean;
    };

export const publicAccess = "public" as const;
export const anyRole = { roles: "any" } as const satisfies RouteAccess;
/** Caller must hold at least one of the roles. */
export const requireRole = (...roles: Role[]) => ({ roles }) as const satisfies RouteAccess;
/** Own-account routes: usable while the password must be changed and while the clinic is inactive. */
export const ownAccount = {
  roles: "any",
  allowPasswordChangeRequired: true,
  allowInactiveClinic: true,
} as const satisfies RouteAccess;
