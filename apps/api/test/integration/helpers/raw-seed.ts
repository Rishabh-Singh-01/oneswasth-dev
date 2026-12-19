import { newId, type Role } from "@oneswasth/shared";
import postgres from "postgres";
import { URLS } from "../env";

/**
 * Superuser seeding for tests that need rows without going through the app (RLS and FORCE RLS
 * bind every other role). WP9 replaces this with fixtures built on the platform services.
 */
export function rawSeed() {
  const admin = postgres(URLS.admin, { max: 1, onnotice: () => {} });
  const run = Math.floor(Math.random() * 1e6)
    .toString()
    .padStart(6, "0");
  let seq = 0;
  const ids = { clinics: [] as string[], users: [] as string[] };

  return {
    admin,
    async clinic(over: { subscription?: "active" | "inactive"; suspended?: boolean } = {}) {
      const id = newId();
      const n = ++seq;
      await admin`insert into app.clinics (id, code, name, subscription_status, suspended_at, suspension_reason)
        values (${id}, ${`t${run}-${n}`}, ${`Clinic ${n}`}, ${over.subscription ?? "inactive"},
                ${over.suspended ? new Date() : null}, ${over.suspended ? "test" : null})`;
      ids.clinics.push(id);
      return id;
    },
    async user(over: { status?: "active" | "deactivated"; mustChange?: boolean } = {}) {
      const id = newId();
      const n = ++seq;
      const deactivated = over.status === "deactivated";
      await admin`insert into app.users (id, full_name, mobile_e164, status, deactivated_at, must_change_password)
        values (${id}, ${`User ${n}`}, ${`+919${run}${String(n).padStart(3, "0")}`}, ${over.status ?? "active"},
                ${deactivated ? new Date() : null}, ${over.mustChange ?? false})`;
      ids.users.push(id);
      return id;
    },
    async member(
      clinicId: string,
      userId: string,
      role: Role,
      status: "active" | "deactivated" = "active",
    ) {
      await admin`insert into app.clinic_memberships (id, clinic_id, user_id, role, status)
        values (${newId()}, ${clinicId}, ${userId}, ${role}, ${status})`;
    },
    async cleanup() {
      if (ids.clinics.length) {
        await admin`delete from app.audit_events where clinic_id in ${admin(ids.clinics)}`;
        await admin`delete from app.clinic_memberships where clinic_id in ${admin(ids.clinics)}`;
      }
      if (ids.users.length) {
        await admin`delete from app.clinic_memberships where user_id in ${admin(ids.users)}`;
        await admin`delete from app.users where id in ${admin(ids.users)}`;
      }
      if (ids.clinics.length)
        await admin`delete from app.clinics where id in ${admin(ids.clinics)}`;
      await admin.end({ timeout: 2 });
    },
  };
}
