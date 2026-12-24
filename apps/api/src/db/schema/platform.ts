import {
  DEFAULT_TIMEZONE,
  Language,
  MembershipStatus,
  Role,
  SetupStatus,
  SubscriptionStatus,
  UserStatus,
} from "@oneswasth/shared";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { app } from "./app";

// Enums are Postgres enums in schema `app`, built from the shared Zod enums so they cannot drift.
// Zod types `.options` as a plain array; Drizzle wants a non-empty tuple (the enums are non-empty).
const tuple = <T extends string>(options: readonly T[]) => options as [T, ...T[]];
export const membershipRole = app.enum("membership_role", tuple(Role.options));
export const preferredLanguage = app.enum("preferred_language", tuple(Language.options));
export const subscriptionStatus = app.enum(
  "subscription_status",
  tuple(SubscriptionStatus.options),
);
export const setupStatus = app.enum("setup_status", tuple(SetupStatus.options));
export const userStatus = app.enum("user_status", tuple(UserStatus.options));
export const membershipStatus = app.enum("membership_status", tuple(MembershipStatus.options));

const ts = (name: string) => timestamp(name, { withTimezone: true });

export const clinics = app.table(
  "clinics",
  {
    id: uuid("id").primaryKey(),
    /** Short unique slug used by the CLI and support. */
    code: text("code").notNull().unique(),
    name: text("name").notNull(),
    // Nullable for now: P2's setup checklist requires them.
    address: text("address"),
    city: text("city"),
    primaryPhone: text("primary_phone"),
    email: text("email"),
    logoPath: text("logo_path"),
    timezone: text("timezone").notNull().default(DEFAULT_TIMEZONE),
    subscriptionStatus: subscriptionStatus("subscription_status").notNull().default("inactive"),
    suspendedAt: ts("suspended_at"),
    suspensionReason: text("suspension_reason"),
    setupStatus: setupStatus("setup_status").notNull().default("setup_incomplete"),
    version: integer("version").notNull().default(1),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("clinics_code_format", sql`${t.code} ~ '^[a-z0-9][a-z0-9-]{2,31}$'`),
    check(
      "clinics_suspension_pair",
      sql`(${t.suspendedAt} is null) = (${t.suspensionReason} is null)`,
    ),
  ],
);

/** `id` equals `auth.users.id`. No cross-schema FK (see the P1 plan); `clinic:show` flags drift. */
export const users = app.table(
  "users",
  {
    id: uuid("id").primaryKey(),
    fullName: text("full_name").notNull(),
    mobileE164: text("mobile_e164").notNull().unique(),
    email: text("email"),
    status: userStatus("status").notNull().default("active"),
    deactivatedAt: ts("deactivated_at"),
    mustChangePassword: boolean("must_change_password").notNull().default(true),
    /** Access tokens issued before this instant are refused (set on password change and reset). */
    tokensValidAfter: ts("tokens_valid_after"),
    preferredLanguage: preferredLanguage("preferred_language").notNull().default("en"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("users_mobile_format", sql`${t.mobileE164} ~ '^\\+91[6-9][0-9]{9}$'`),
    check(
      "users_status_deactivated_at",
      sql`(${t.status} = 'active' and ${t.deactivatedAt} is null) or (${t.status} = 'deactivated' and ${t.deactivatedAt} is not null)`,
    ),
  ],
);

/** One row per (user, role) in the user's single clinic. Never deleted: status changes instead. */
export const clinicMemberships = app.table(
  "clinic_memberships",
  {
    id: uuid("id").primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    role: membershipRole("role").notNull(),
    status: membershipStatus("status").notNull().default("active"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    unique("clinic_memberships_clinic_user_role").on(t.clinicId, t.userId, t.role),
    // Target for later composite FKs, e.g. (clinic_id, doctor_id) -> memberships.
    unique("clinic_memberships_clinic_id_id").on(t.clinicId, t.id),
    // MVP: one active receptionist per clinic.
    uniqueIndex("clinic_memberships_one_receptionist")
      .on(t.clinicId)
      .where(sql`${t.role} = 'receptionist' and ${t.status} = 'active'`),
    // Pipeline step 2 lookup.
    index("clinic_memberships_user_active").on(t.userId).where(sql`${t.status} = 'active'`),
  ],
);
