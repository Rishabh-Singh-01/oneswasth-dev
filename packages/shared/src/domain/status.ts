import { z } from "zod";

/** Lifecycle enums shared by the DB schema (Postgres enums are built from these) and the API. */
export const UserStatus = z.enum(["active", "deactivated"]);
export type UserStatus = z.infer<typeof UserStatus>;

export const MembershipStatus = z.enum(["active", "deactivated"]);
export type MembershipStatus = z.infer<typeof MembershipStatus>;

export const SubscriptionStatus = z.enum(["active", "inactive"]);
export type SubscriptionStatus = z.infer<typeof SubscriptionStatus>;

export const SetupStatus = z.enum(["setup_incomplete", "pending_activation", "active"]);
export type SetupStatus = z.infer<typeof SetupStatus>;
