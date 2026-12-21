import { Navigate, Outlet } from "react-router";
import { isSetupMode, useMe } from "../../features/auth";
import { navFor } from "./nav";

/**
 * Layout route for the `/setup/*` screens. Anyone who is not an owner is sent to their own home.
 * This only hides pages: the API is the authority on what a role may do.
 */
export function OwnerOnly() {
  const me = useMe().data;
  if (!me) {
    return null;
  }
  if (!me.roles.includes("owner")) {
    return <Navigate to={navFor(me.roles, { setupOnly: isSetupMode(me) }).home} replace />;
  }
  return <Outlet />;
}
