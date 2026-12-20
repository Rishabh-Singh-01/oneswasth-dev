import type { MeResponse, Role } from "@oneswasth/shared";

/**
 * An owner of a clinic that is not active yet (still being set up) works in "setup mode": the shell
 * with the owner section only. Everyone else, and every suspended clinic, sees the inactive page.
 */
export function isSetupMode(me: Pick<MeResponse, "roles" | "clinic">): boolean {
  return me.clinic.access === "inactive" && me.roles.includes("owner");
}

export type RoleLabel = "owner" | "doctor" | "receptionist" | "ownerDoctor";

/** Which `nav:roles.*` label describes this role set ("Doctor & Clinic Owner" for both). */
export function roleLabel(roles: readonly Role[]): RoleLabel {
  if (roles.includes("owner") && roles.includes("doctor")) {
    return "ownerDoctor";
  }
  if (roles.includes("owner")) {
    return "owner";
  }
  if (roles.includes("doctor")) {
    return "doctor";
  }
  return "receptionist";
}
