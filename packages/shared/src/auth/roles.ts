import { z } from "zod";

export const Role = z.enum(["owner", "receptionist", "doctor"]);
export type Role = z.infer<typeof Role>;

/**
 * Role sets one user may hold in their clinic (MVP allowlist, ADR §4): each single role,
 * plus owner + doctor. Extending the allowlist is a change to this list only.
 */
export const ALLOWED_ROLE_SETS: readonly (readonly Role[])[] = [
  ["owner"],
  ["receptionist"],
  ["doctor"],
  ["owner", "doctor"],
];

const key = (roles: readonly Role[]): string => [...new Set(roles)].sort().join("+");
const allowedKeys = new Set(ALLOWED_ROLE_SETS.map(key));

/** Order-insensitive; duplicates are ignored; the empty set is never allowed. */
export const isAllowedRoleSet = (roles: readonly Role[]): boolean => allowedKeys.has(key(roles));

/** True when the user holds at least one of the allowed roles. */
export const hasAnyRole = (held: readonly Role[], allowed: readonly Role[]): boolean =>
  allowed.some((r) => held.includes(r));

const ROLE_ORDER: readonly Role[] = ["owner", "doctor", "receptionist"];

/** Display order: owner, doctor, receptionist. Returns a new array. Sorts `items` by `roleOf`. */
export const sortRoles = <T = Role>(
  items: readonly T[],
  roleOf: (item: T) => Role = (item) => item as Role,
): T[] => [...items].sort((a, b) => ROLE_ORDER.indexOf(roleOf(a)) - ROLE_ORDER.indexOf(roleOf(b)));
