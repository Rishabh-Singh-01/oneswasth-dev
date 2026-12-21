import type { MembershipStatus } from "./status";

const TRANSITIONS: Record<MembershipStatus, readonly MembershipStatus[]> = {
  active: ["deactivated"],
  deactivated: ["active"],
};

/** DOM-STATE-1: used by the API to validate and by the UI to enable buttons. */
export const canTransitionMembership = (from: MembershipStatus, to: MembershipStatus): boolean =>
  TRANSITIONS[from].includes(to);
