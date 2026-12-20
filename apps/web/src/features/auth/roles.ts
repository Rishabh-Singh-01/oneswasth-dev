import type { Role } from "@oneswasth/shared";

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
