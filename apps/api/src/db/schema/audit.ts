import { sql } from "drizzle-orm";
import { index, jsonb, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { app } from "./app";
import { clinics, membershipRole } from "./platform";

export const auditActorKind = app.enum("audit_actor_kind", ["user", "platform_admin", "system"]);

/** Append-only (UPDATE/DELETE revoked in 0002_platform_rls). `id` is a server-generated UUIDv7. */
export const auditEvents = app.table(
  "audit_events",
  {
    id: uuid("id").primaryKey(),
    clinicId: uuid("clinic_id").references(() => clinics.id),
    actorUserId: uuid("actor_user_id"),
    actorKind: auditActorKind("actor_kind").notNull(),
    /** Every role the actor held at the time (a user can hold several in one clinic). */
    actorRoles: membershipRole("actor_roles").array(),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    requestId: text("request_id"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("audit_events_clinic_at").on(t.clinicId, sql`${t.at} desc`),
    index("audit_events_entity").on(t.entityType, t.entityId),
  ],
);
