import { newId, type Role } from "@oneswasth/shared";
import postgres from "postgres";
import { URLS } from "../env";

/** Tenant tables since P2, children first, so a clinic's rows can be removed before its memberships. */
export const TENANT_TABLES = [
  "follow_up_events",
  "follow_ups",
  "document_events",
  "document_files",
  "documents",
  "consultation_notes",
  "visit_queue_events",
  "visit_status_events",
  "appointment_events",
  "visits",
  "appointments",
  "doctor_queue_days",
  "doctor_availability",
  "clinic_day_closures",
  "visit_counters",
  "patient_correction_suggestions",
  "patients",
  "patient_counters",
  "doctor_schedule_blocks",
  "doctor_date_exceptions",
  "doctor_profiles",
  "clinic_hours",
  "clinic_date_exceptions",
  "clinic_settings",
] as const;

/**
 * Superuser seeding for tests that need rows without going through the app (RLS and FORCE RLS
 * bind every other role). `fixtures.ts` builds on it for the suites that provision real users.
 */
export function rawSeed() {
  const admin = postgres(URLS.admin, { max: 1, onnotice: () => undefined });
  const run = Math.floor(Math.random() * 1e6)
    .toString()
    .padStart(6, "0");
  let seq = 0;
  let mobileSeq = 0;
  const mobiles = new Map<string, string>();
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
    async user(
      over: {
        id?: string;
        mobile?: string;
        status?: "active" | "deactivated";
        mustChange?: boolean;
      } = {},
    ) {
      const id = over.id ?? newId();
      const n = ++seq;
      const deactivated = over.status === "deactivated";
      const mobile = over.mobile ?? `+919${run}${String(n).padStart(3, "0")}`;
      await admin`insert into app.users (id, full_name, mobile_e164, status, deactivated_at, must_change_password)
        values (${id}, ${`User ${n}`}, ${mobile}, ${over.status ?? "active"},
                ${deactivated ? new Date() : null}, ${over.mustChange ?? false})`;
      ids.users.push(id);
      mobiles.set(id, mobile);
      return id;
    },
    /** The E.164 number given to a seeded user. */
    mobile: (userId: string) => mobiles.get(userId) as string,
    /** The next unused mobile, for creating the auth user before its app row. */
    nextMobile: () => `+919${run}${String(++mobileSeq + 500).padStart(3, "0")}`,
    async member(
      clinicId: string,
      userId: string,
      role: Role,
      status: "active" | "deactivated" = "active",
    ) {
      await admin`insert into app.clinic_memberships (id, clinic_id, user_id, role, status)
        values (${newId()}, ${clinicId}, ${userId}, ${role}, ${status})`;
    },
    /** Register rows created through the app (platform services) so `cleanup` removes them too. */
    track(kind: "clinic" | "user", id: string) {
      (kind === "clinic" ? ids.clinics : ids.users).push(id);
    },
    async cleanup() {
      if (ids.clinics.length) {
        await admin`delete from app.audit_events where clinic_id in ${admin(ids.clinics)}`;
        for (const table of TENANT_TABLES) {
          await admin`delete from ${admin(`app.${table}`)} where clinic_id in ${admin(ids.clinics)}`;
        }
        await admin`delete from app.clinic_memberships where clinic_id in ${admin(ids.clinics)}`;
      }
      if (ids.users.length) {
        await admin`delete from app.clinic_memberships where user_id in ${admin(ids.users)}`;
        await admin`delete from app.users where id in ${admin(ids.users)}`;
      }
      if (ids.clinics.length) {
        await admin`delete from app.clinics where id in ${admin(ids.clinics)}`;
      }
      await admin.end({ timeout: 2 });
    },
  };
}
