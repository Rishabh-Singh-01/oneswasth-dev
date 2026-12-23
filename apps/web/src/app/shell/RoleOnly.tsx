import type { Role } from "@oneswasth/shared";
import { Navigate, Outlet } from "react-router";
import { isSetupMode, useMe } from "../../features/auth";
import { navFor } from "./nav";

/**
 * Layout route for screens that belong to some roles. Anyone else is sent to their own home, and so
 * is everyone but the owner while the clinic is being set up. This only hides pages: the API is the
 * authority on what a role may do.
 */
export function RoleOnly({ allow }: { allow: readonly Role[] }) {
  const me = useMe().data;
  if (!me) {
    return null;
  }
  const setupOnly = isSetupMode(me);
  const usable = setupOnly ? me.roles.filter((r) => r === "owner") : me.roles;
  if (!usable.some((r) => allow.includes(r))) {
    return <Navigate to={navFor(me.roles, { setupOnly }).home} replace />;
  }
  return <Outlet />;
}
