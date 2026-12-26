import { fileURLToPath } from "node:url";
import { newId } from "@oneswasth/shared";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bootstrapLocal } from "../../scripts/lib/local-db";
import { URLS } from "./env";
import { TENANT_TABLES } from "./helpers/raw-seed";

const api = postgres(URLS.api, { max: 1, prepare: false, onnotice: () => undefined });
const admin = postgres(URLS.admin, { max: 1, onnotice: () => undefined }); // superuser: seeds + cleans

type Ctx = { clinic?: string; user?: string };
/** Run `fn` as app_api with transaction-local context, like withClinicTx does. */
const as = <T>(ctx: Ctx, fn: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> =>
  api.begin(async (tx) => {
    await tx`select set_config('app.clinic_id', ${ctx.clinic ?? ""}, true),
                    set_config('app.user_id', ${ctx.user ?? ""}, true)`;
    return fn(tx) as Promise<T>;
  }) as Promise<T>;

const run = Math.floor(Math.random() * 1e8)
  .toString()
  .padStart(8, "0");
const A = {
  followUp: newId(),
  document: newId(),
  visit: newId(),
  patient: newId(),
  clinic: newId(),
  u1: newId(),
  u2: newId(),
  m1: newId(),
  m2: newId(),
};
const B = {
  followUp: newId(),
  document: newId(),
  visit: newId(),
  patient: newId(),
  clinic: newId(),
  u1: newId(),
  m1: newId(),
};
const mobile = (n: number) => `+919${run}${n}`;
const queueDayA = newId();
const appointmentA = newId();
const auditA = newId();
const auditB = newId();
const auditPlatform = newId();

beforeAll(async () => {
  await admin`insert into app.clinics (id, code, name) values
    (${A.clinic}, ${`rls-a-${run}`}, 'Clinic A'), (${B.clinic}, ${`rls-b-${run}`}, 'Clinic B')`;
  await admin`insert into app.users (id, full_name, mobile_e164) values
    (${A.u1}, 'A One', ${mobile(1)}), (${A.u2}, 'A Two', ${mobile(2)}), (${B.u1}, 'B One', ${mobile(3)})`;
  await admin`insert into app.clinic_memberships (id, clinic_id, user_id, role) values
    (${A.m1}, ${A.clinic}, ${A.u1}, 'owner'), (${A.m2}, ${A.clinic}, ${A.u2}, 'doctor'),
    (${B.m1}, ${B.clinic}, ${B.u1}, 'receptionist')`;
  for (const c of [A, B]) {
    await admin`insert into app.clinic_settings (clinic_id) values (${c.clinic})`;
    await admin`insert into app.clinic_hours (id, clinic_id, weekday, opens_at, closes_at, created_by)
      values (${newId()}, ${c.clinic}, 1, '09:00', '17:00', ${c.u1})`;
    await admin`insert into app.clinic_date_exceptions (id, clinic_id, date, kind, created_by)
      values (${newId()}, ${c.clinic}, '2030-01-01', 'closed', ${c.u1})`;
    await admin`insert into app.patient_counters (clinic_id, last_number) values (${c.clinic}, 1001)`;
    await admin`insert into app.patients (id, clinic_id, patient_number, full_name, name_search, created_by)
      values (${c.patient}, ${c.clinic}, 1001, 'P One', 'p one', ${c.u1})`;
    await admin`insert into app.patient_correction_suggestions (id, clinic_id, patient_id, note, suggested_by)
      values (${newId()}, ${c.clinic}, ${c.patient}, 'Name is misspelt', ${c.u1})`;
    await admin`insert into app.visit_counters (clinic_id, last_number) values (${c.clinic}, 1001)`;
    await admin`insert into app.visits (id, clinic_id, visit_number, patient_id, visit_type, status, clinic_date, registered_at, created_by)
      values (${c.visit}, ${c.clinic}, 1001, ${c.patient}, 'walk_in', 'registered', '2026-12-25', now(), ${c.u1})`;
    await admin`insert into app.visit_status_events (id, clinic_id, visit_id, to_status, actor_id)
      values (${newId()}, ${c.clinic}, ${c.visit}, 'registered', ${c.u1})`;
    await admin`insert into app.visit_queue_events (id, clinic_id, visit_id, kind, from_doctor_id, to_doctor_id, from_position, to_position, actor_id)
      values (${newId()}, ${c.clinic}, ${c.visit}, 'reorder', ${c.m1}, ${c.m1}, 1, 2, ${c.u1})`;
    await admin`insert into app.clinic_day_closures (id, clinic_id, clinic_date, closed_by, unresolved_snapshot)
      values (${newId()}, ${c.clinic}, '2026-12-25', ${c.u1}, '{}')`;
    await admin`insert into app.follow_ups (id, clinic_id, patient_id, due_date, reminder_channel, created_by)
      values (${c.followUp}, ${c.clinic}, ${c.patient}, '2027-01-05', 'none', ${c.u1})`;
    await admin`insert into app.follow_up_events (id, clinic_id, follow_up_id, kind, to_status, actor_id)
      values (${newId()}, ${c.clinic}, ${c.followUp}, 'status', 'active', ${c.u1})`;
    await admin`insert into app.documents (id, clinic_id, patient_id, type, sort_date, created_by)
      values (${c.document}, ${c.clinic}, ${c.patient}, 'other', '2026-12-25', ${c.u1})`;
    await admin`insert into app.document_files (id, clinic_id, document_id, version_number, storage_path, mime_type, size_bytes, uploaded_by)
      values (${newId()}, ${c.clinic}, ${c.document}, 1, ${`rls/${c.document}`}, 'image/jpeg', 100, ${c.u1})`;
    await admin`insert into app.document_events (id, clinic_id, document_id, kind, actor_id)
      values (${newId()}, ${c.clinic}, ${c.document}, 'replaced', ${c.u1})`;
  }
  await admin`insert into app.doctor_profiles (id, clinic_id) values (${A.m2}, ${A.clinic})`;
  await admin`insert into app.doctor_schedule_blocks (id, clinic_id, doctor_id, weekday, starts_at, ends_at, created_by)
    values (${newId()}, ${A.clinic}, ${A.m2}, 2, '10:00', '12:00', ${A.u1})`;
  await admin`insert into app.doctor_queue_days (id, clinic_id, doctor_id, clinic_date)
    values (${queueDayA}, ${A.clinic}, ${A.m2}, '2026-12-25')`;
  await admin`insert into app.doctor_availability (doctor_id, clinic_id, status, clinic_date, updated_by)
    values (${A.m2}, ${A.clinic}, 'delayed', '2026-12-25', ${A.u1})`;
  await admin`insert into app.consultation_notes (id, clinic_id, visit_id, doctor_id, entry_number, body)
    values (${newId()}, ${A.clinic}, ${A.visit}, ${A.m2}, 1, 'Rest and fluids')`;
  await admin`insert into app.doctor_date_exceptions (id, clinic_id, doctor_id, date, kind, created_by)
    values (${newId()}, ${A.clinic}, ${A.m2}, '2030-01-01', 'unavailable', ${A.u1})`;
  await admin`insert into app.appointments (id, clinic_id, patient_id, doctor_id, starts_at, slot_minutes, clinic_date, created_by)
    values (${appointmentA}, ${A.clinic}, ${A.patient}, ${A.m2}, '2030-01-02T05:00:00Z', 10, '2030-01-02', ${A.u1})`;
  await admin`insert into app.appointment_events (id, clinic_id, appointment_id, kind, to_status, actor_id)
    values (${newId()}, ${A.clinic}, ${appointmentA}, 'status', 'scheduled', ${A.u1})`;
  await admin`insert into app.audit_events (id, clinic_id, actor_kind, action, entity_type, entity_id) values
    (${auditA}, ${A.clinic}, 'system', 't', 'clinic', ${A.clinic}),
    (${auditB}, ${B.clinic}, 'system', 't', 'clinic', ${B.clinic}),
    (${auditPlatform}, null, 'platform_admin', 't', 'clinic', ${A.clinic})`;
});

afterAll(async () => {
  const ids = [A.clinic, B.clinic];
  await admin`delete from app.audit_events where id in (${auditA}, ${auditB}, ${auditPlatform}) or clinic_id in ${admin(ids)}`;
  for (const t of TENANT_TABLES) {
    await admin`delete from ${admin(`app.${t}`)} where clinic_id in ${admin(ids)}`;
  }
  await admin`delete from app.clinic_memberships where clinic_id in ${admin(ids)}`;
  await admin`delete from app.users where id in ${admin([A.u1, A.u2, B.u1])}`;
  await admin`delete from app.clinics where id in ${admin(ids)}`;
  await Promise.all([api.end({ timeout: 2 }), admin.end({ timeout: 2 })]);
});

/** Seeded for clinic A only: clinic B has no doctor. */
const DOCTOR_TABLES: readonly string[] = [
  "consultation_notes",
  "doctor_profiles",
  "doctor_schedule_blocks",
  "doctor_queue_days",
  "doctor_availability",
  "doctor_date_exceptions",
  "appointments",
  "appointment_events",
];
const tables = ["clinics", "users", "clinic_memberships", "audit_events"] as const;
describe("no context", () => {
  it.each(tables)("%s returns 0 rows", async (t) => {
    expect(await api.unsafe(`select * from app.${t}`)).toHaveLength(0);
  });
});

describe("user-only context (the auth lookup)", () => {
  it("sees the user's own row, memberships and clinic, and nothing of another clinic", async () => {
    await as({ user: A.u1 }, async (tx) => {
      expect((await tx`select id from app.users`).map((r) => r.id)).toEqual([A.u1]);
      expect((await tx`select id from app.clinic_memberships`).map((r) => r.id)).toEqual([A.m1]);
      expect((await tx`select id from app.clinics`).map((r) => r.id)).toEqual([A.clinic]);
      expect(await tx`select id from app.audit_events`).toHaveLength(0);
    });
  });
  it("a user of clinic B never sees clinic A", async () => {
    await as({ user: B.u1 }, async (tx) => {
      expect((await tx`select id from app.clinics`).map((r) => r.id)).toEqual([B.clinic]);
      expect((await tx`select id from app.users`).map((r) => r.id)).toEqual([B.u1]);
    });
  });
});

describe("clinic context", () => {
  it("sees only that clinic's members, memberships and audit rows", async () => {
    await as({ clinic: A.clinic }, async (tx) => {
      const users = await tx`select id from app.users`;
      expect(users.map((r) => r.id).sort()).toEqual([A.u1, A.u2].sort());
      expect((await tx`select id from app.clinics`).map((r) => r.id)).toEqual([A.clinic]);
      expect((await tx`select id from app.clinic_memberships`).map((r) => r.id).sort()).toEqual(
        [A.m1, A.m2].sort(),
      );
      // platform-level (NULL clinic) audit rows are never visible to a tenant
      expect((await tx`select id from app.audit_events`).map((r) => r.id)).toEqual([auditA]);
    });
  });
  it("does not see another clinic's rows even when asked by id", async () => {
    await as({ clinic: A.clinic }, async (tx) => {
      expect(await tx`select id from app.clinics where id = ${B.clinic}`).toHaveLength(0);
      expect(await tx`select id from app.users where id = ${B.u1}`).toHaveLength(0);
      expect(await tx`select id from app.clinic_memberships where id = ${B.m1}`).toHaveLength(0);
    });
  });
});

describe("writes", () => {
  it("cannot insert a membership, clinic or audit row for another clinic (WITH CHECK)", async () => {
    const insertMembership = as(
      { clinic: A.clinic },
      (tx) =>
        tx`insert into app.clinic_memberships (id, clinic_id, user_id, role)
         values (${newId()}, ${B.clinic}, ${A.u2}, 'owner')`,
    );
    await expect(insertMembership).rejects.toThrow(/row-level security/);
    const insertClinic = as(
      { clinic: A.clinic },
      (tx) =>
        tx`insert into app.clinics (id, code, name) values (${newId()}, ${`rls-x-${run}`}, 'X')`,
    );
    await expect(insertClinic).rejects.toThrow(/row-level security/);
    const insertAudit = as(
      { clinic: A.clinic },
      (tx) =>
        tx`insert into app.audit_events (id, clinic_id, actor_kind, action, entity_type, entity_id)
         values (${newId()}, ${B.clinic}, 'user', 't', 'clinic', ${B.clinic})`,
    );
    await expect(insertAudit).rejects.toThrow(/row-level security/);
  });
  it("a user can only insert their own users row", async () => {
    const other = as(
      { clinic: A.clinic, user: A.u1 },
      (tx) =>
        tx`insert into app.users (id, full_name, mobile_e164)
         values (${newId()}, 'Mallory', ${mobile(9)})`,
    );
    await expect(other).rejects.toThrow(/row-level security/);
  });
  it("UPDATE of another clinic's or user's row matches nothing", async () => {
    await as({ clinic: A.clinic, user: A.u1 }, async (tx) => {
      expect(
        await tx`update app.clinics set name = 'hacked' where id = ${B.clinic} returning id`,
      ).toHaveLength(0);
      expect(
        await tx`update app.clinic_memberships set status = 'deactivated' where id = ${B.m1} returning id`,
      ).toHaveLength(0);
      // users UPDATE is own-row only (P2 widens it for owners)
      expect(
        await tx`update app.users set full_name = 'x' where id = ${A.u2} returning id`,
      ).toHaveLength(0);
      expect(
        await tx`update app.users set full_name = 'A One!' where id = ${A.u1} returning id`,
      ).toHaveLength(1);
    });
    const [b] = await admin`select name from app.clinics where id = ${B.clinic}`;
    expect(b?.name).toBe("Clinic B");
  });
  it("cannot move a row into another clinic with UPDATE (WITH CHECK)", async () => {
    await expect(
      as(
        { clinic: A.clinic },
        (tx) => tx`update app.clinic_memberships set clinic_id = ${B.clinic} where id = ${A.m2}`,
      ),
    ).rejects.toThrow(/row-level security/);
  });
  it("platform-level audit rows (NULL clinic) are writable only without a clinic context", async () => {
    await as(
      {},
      (tx) =>
        tx`insert into app.audit_events (id, clinic_id, actor_kind, action, entity_type, entity_id)
         values (${newId()}, null, 'system', 't', 'clinic', ${A.clinic})`,
    );
    await expect(
      as(
        { clinic: A.clinic },
        (tx) =>
          tx`insert into app.audit_events (id, clinic_id, actor_kind, action, entity_type, entity_id)
           values (${newId()}, null, 'system', 't', 'clinic', ${A.clinic})`,
      ),
    ).rejects.toThrow(/row-level security/);
    await admin`delete from app.audit_events where clinic_id is null and entity_id = ${A.clinic}`;
    await admin`insert into app.audit_events (id, clinic_id, actor_kind, action, entity_type, entity_id)
      values (${auditPlatform}, null, 'platform_admin', 't', 'clinic', ${A.clinic})`;
  });
});

/** Run as app_api with only the lookup settings (no clinic or user context). */
const lookup = <T>(
  g: { code?: string; mobile?: string },
  fn: (tx: postgres.TransactionSql) => Promise<T>,
): Promise<T> =>
  api.begin(async (tx) => {
    await tx`select set_config('app.lookup_clinic_code', ${g.code ?? ""}, true),
                    set_config('app.lookup_mobile', ${g.mobile ?? ""}, true)`;
    return fn(tx) as Promise<T>;
  }) as Promise<T>;

describe("directory lookup context (platform tooling)", () => {
  it("a clinic code makes exactly that clinic visible, and nothing else", async () => {
    await lookup({ code: `rls-a-${run}` }, async (tx) => {
      expect((await tx`select id from app.clinics`).map((r) => r.id)).toEqual([A.clinic]);
      expect(await tx`select id from app.users`).toHaveLength(0);
      expect(await tx`select id from app.clinic_memberships`).toHaveLength(0);
      expect(await tx`select id from app.audit_events`).toHaveLength(0);
    });
  });
  it("a mobile number makes exactly that user visible, and nothing else", async () => {
    await lookup({ mobile: mobile(3) }, async (tx) => {
      expect((await tx`select id from app.users`).map((r) => r.id)).toEqual([B.u1]);
      expect(await tx`select id from app.clinics`).toHaveLength(0);
      expect(await tx`select id from app.clinic_memberships`).toHaveLength(0);
    });
  });
  it("unknown values, empty values and partial matches expose nothing", async () => {
    for (const g of [
      { code: "nope" },
      { code: `rls-a-${run}`.slice(0, -1) },
      { code: "" },
      { mobile: "+919000000000" },
      { mobile: "" },
      {},
    ]) {
      await lookup(g, async (tx) => {
        expect(await tx`select id from app.clinics`).toHaveLength(0);
        expect(await tx`select id from app.users`).toHaveLength(0);
      });
    }
  });
  it("is read-only: it grants no insert or update", async () => {
    await lookup({ code: `rls-a-${run}`, mobile: mobile(1) }, async (tx) => {
      expect(
        await tx`update app.clinics set name = 'x' where id = ${A.clinic} returning id`,
      ).toHaveLength(0);
      expect(
        await tx`update app.users set full_name = 'x' where id = ${A.u1} returning id`,
      ).toHaveLength(0);
    });
    await expect(
      lookup(
        { code: `rls-a-${run}` },
        (tx) =>
          tx`insert into app.clinic_memberships (id, clinic_id, user_id, role) values (${newId()}, ${A.clinic}, ${A.u2}, 'owner')`,
      ),
    ).rejects.toThrow(/row-level security/);
  });
  it("combines with a user-only context to read that user's memberships and clinic", async () => {
    await as({ user: A.u1 }, async (tx) => {
      await tx`select set_config('app.lookup_mobile', ${mobile(1)}, true)`;
      expect((await tx`select id from app.clinic_memberships`).map((r) => r.id)).toEqual([A.m1]);
    });
  });
});

describe("append-only and no hard deletes", () => {
  it("UPDATE and DELETE on audit_events are permission denied", async () => {
    await expect(
      as(
        { clinic: A.clinic },
        (tx) => tx`update app.audit_events set action = 'x' where id = ${auditA}`,
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      as({ clinic: A.clinic }, (tx) => tx`delete from app.audit_events where id = ${auditA}`),
    ).rejects.toThrow(/permission denied/);
    await expect(api`truncate app.audit_events`).rejects.toThrow(/permission denied/);
  });
  it.each(["clinics", "users", "clinic_memberships"])(
    "DELETE on %s is permission denied",
    async (t) => {
      await expect(api.unsafe(`delete from app.${t}`)).rejects.toThrow(/permission denied/);
      await expect(api.unsafe(`truncate app.${t}`)).rejects.toThrow(/permission denied/);
    },
  );
});

describe("lockdown", () => {
  it.each(["anon", "authenticated"])("%s is denied on every platform table", async (role) => {
    for (const t of tables) {
      await expect(
        admin.begin(async (tx) => {
          await tx.unsafe(`set local role ${role}`);
          await tx.unsafe(`select * from app.${t}`);
        }),
      ).rejects.toThrow(/permission denied/);
    }
  });
  it("RLS is enabled and forced on all four tables", async () => {
    const rows = await admin`select relname, relrowsecurity, relforcerowsecurity from pg_class
      where relnamespace = 'app'::regnamespace and relname in ${admin([...tables])}`;
    expect(rows).toHaveLength(4);
    for (const r of rows) {
      expect([r.relname, r.relrowsecurity, r.relforcerowsecurity]).toEqual([r.relname, true, true]);
    }
  });
});

describe("idempotency", () => {
  it("bootstrap and migrate can run twice without error or drift", async () => {
    await bootstrapLocal(admin);
    await bootstrapLocal(admin);
    const owner = postgres(URLS.owner, { max: 1, prepare: false, onnotice: () => undefined });
    try {
      for (let i = 0; i < 2; i++) {
        await migrate(drizzle(owner), {
          migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)),
          migrationsSchema: "drizzle",
        });
      }
    } finally {
      await owner.end({ timeout: 2 });
    }
    // still locked down afterwards
    expect(await api`select * from app.users`).toHaveLength(0);
  });
});

describe("tenant tables (P2 onwards)", () => {
  it.each(TENANT_TABLES)("%s: no context returns 0 rows", async (t) => {
    expect(await api.unsafe(`select * from app.${t}`)).toHaveLength(0);
  });

  it.each(TENANT_TABLES.filter((t) => !DOCTOR_TABLES.includes(t)))(
    "%s: clinic A sees only its own rows",
    async (t) => {
      await as({ clinic: A.clinic }, async (tx) => {
        const rows = await tx.unsafe(`select clinic_id from app.${t}`);
        expect(rows.length).toBeGreaterThan(0);
        expect(new Set(rows.map((r) => r.clinic_id))).toEqual(new Set([A.clinic]));
      });
    },
  );

  it("doctor tables are visible to their own clinic only", async () => {
    for (const t of DOCTOR_TABLES) {
      await as({ clinic: A.clinic }, async (tx) => {
        expect(await tx.unsafe(`select 1 from app.${t}`)).toHaveLength(1);
      });
      await as({ clinic: B.clinic }, async (tx) => {
        expect(await tx.unsafe(`select 1 from app.${t}`)).toHaveLength(0);
      });
    }
  });

  it("another clinic's rows cannot be updated, and a row cannot be moved to another clinic", async () => {
    await as({ clinic: A.clinic }, async (tx) => {
      expect(
        await tx`update app.clinic_settings set version = 9 where clinic_id = ${B.clinic} returning clinic_id`,
      ).toHaveLength(0);
      expect(
        await tx`update app.clinic_hours set retired_at = now() where clinic_id = ${B.clinic} returning id`,
      ).toHaveLength(0);
    });
    await expect(
      as({ clinic: A.clinic }, (tx) => tx`update app.clinic_hours set clinic_id = ${B.clinic}`),
    ).rejects.toThrow(/row-level security/);
    const [b] = await admin`select version from app.clinic_settings where clinic_id = ${B.clinic}`;
    expect(b?.version).toBe(1);
  });

  it("cannot insert rows for another clinic (WITH CHECK)", async () => {
    await expect(
      as(
        { clinic: A.clinic },
        (tx) => tx`insert into app.clinic_date_exceptions (id, clinic_id, date, kind, created_by)
          values (${newId()}, ${B.clinic}, '2030-02-02', 'closed', ${A.u1})`,
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(
        { clinic: A.clinic },
        (tx) => tx`insert into app.doctor_profiles (id, clinic_id) values (${B.m1}, ${B.clinic})`,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("a doctor profile needs a membership of the same clinic", async () => {
    await expect(
      as(
        { clinic: A.clinic },
        (tx) =>
          tx`insert into app.doctor_profiles (id, clinic_id) values (${newId()}, ${A.clinic})`,
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("only one active date exception per clinic and date; a cancelled one frees the date", async () => {
    const dup = (tx: postgres.TransactionSql) =>
      tx`insert into app.clinic_date_exceptions (id, clinic_id, date, kind, created_by)
         values (${newId()}, ${A.clinic}, '2030-01-01', 'closed', ${A.u1})`;
    await expect(as({ clinic: A.clinic }, dup)).rejects.toThrow(
      /clinic_date_exceptions_clinic_id_date_key/,
    );
    await as({ clinic: A.clinic }, async (tx) => {
      await tx`update app.clinic_date_exceptions set cancelled_at = now(), cancelled_by = ${A.u1} where date = '2030-01-01'`;
      await dup(tx);
    });
  });

  it("check constraints reject bad times, weekdays and slot lengths", async () => {
    const bad = (q: (tx: postgres.TransactionSql) => unknown, name: RegExp) =>
      expect(as({ clinic: A.clinic }, async (tx) => q(tx))).rejects.toThrow(name);
    await bad(
      (
        tx,
      ) => tx`insert into app.clinic_hours (id, clinic_id, weekday, opens_at, closes_at, created_by)
        values (${newId()}, ${A.clinic}, 1, '17:00', '09:00', ${A.u1})`,
      /clinic_hours_times_check/,
    );
    await bad(
      (
        tx,
      ) => tx`insert into app.clinic_hours (id, clinic_id, weekday, opens_at, closes_at, created_by)
        values (${newId()}, ${A.clinic}, 8, '09:00', '17:00', ${A.u1})`,
      /clinic_hours_weekday_check/,
    );
    await bad(
      (tx) =>
        tx`update app.clinic_date_exceptions set kind = 'modified_hours' where clinic_id = ${A.clinic}`,
      /clinic_date_exceptions_times_check/,
    );
    await bad(
      (tx) => tx`update app.doctor_profiles set slot_minutes = 12`,
      /doctor_profiles_slot_minutes_check/,
    );
  });

  it("patients: no cross-clinic writes, and a correction needs a patient of the same clinic", async () => {
    await as({ clinic: A.clinic }, async (tx) => {
      expect(
        await tx`update app.patients set full_name = 'x' where id = ${B.patient} returning id`,
      ).toHaveLength(0);
    });
    await expect(
      as(
        { clinic: A.clinic },
        (
          tx,
        ) => tx`insert into app.patients (id, clinic_id, patient_number, full_name, name_search, created_by)
          values (${newId()}, ${B.clinic}, 5, 'x', 'x', ${A.u1})`,
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(
        { clinic: A.clinic },
        (
          tx,
        ) => tx`insert into app.patient_correction_suggestions (id, clinic_id, patient_id, note, suggested_by)
          values (${newId()}, ${A.clinic}, ${B.patient}, 'x', ${A.u1})`,
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("patients: one number per clinic, one age fact, and a consistent resolution", async () => {
    const bad = (q: (tx: postgres.TransactionSql) => unknown, name: RegExp) =>
      expect(as({ clinic: A.clinic }, async (tx) => q(tx))).rejects.toThrow(name);
    await bad(
      (
        tx,
      ) => tx`insert into app.patients (id, clinic_id, patient_number, full_name, name_search, created_by)
        values (${newId()}, ${A.clinic}, 1001, 'x', 'x', ${A.u1})`,
      /patients_clinic_id_patient_number_key/,
    );
    await bad(
      (tx) =>
        tx`update app.patients set dob = '1990-01-01', age_years = 30, age_recorded_on = '2026-01-01'`,
      /patients_dob_or_age_check/,
    );
    await bad((tx) => tx`update app.patients set age_years = 30`, /patients_age_recorded_on_check/);
    await bad(
      (tx) => tx`update app.patient_correction_suggestions set status = 'applied'`,
      /patient_correction_suggestions_resolved_check/,
    );
  });

  it("visits: patient, doctor and queue must belong together", async () => {
    const insert = (over: { clinic?: string; patient?: string; doctor?: string; queue?: string }) =>
      as(
        { clinic: A.clinic },
        (
          tx,
        ) => tx`insert into app.visits (id, clinic_id, visit_number, patient_id, doctor_id, queue_day_id,
            visit_type, status, clinic_date, registered_at, created_by)
          values (${newId()}, ${over.clinic ?? A.clinic}, 2000, ${over.patient ?? A.patient}, ${over.doctor ?? null},
            ${over.queue ?? null}, 'walk_in', 'registered', '2026-12-25', now(), ${A.u1})`,
      );
    await expect(insert({ clinic: B.clinic })).rejects.toThrow(/row-level security/);
    await expect(insert({ patient: B.patient })).rejects.toThrow(/visits_patient_fkey/);
    await expect(insert({ doctor: A.m1 })).rejects.toThrow(/visits_doctor_fkey/); // not a doctor
    await expect(insert({ doctor: A.m2, queue: newId() })).rejects.toThrow(/visits_queue_day_fkey/);
  });

  it("visits: a neighbour swap works in one UPDATE, a shared position does not", async () => {
    const [p2, v2] = [newId(), newId()];
    await admin`insert into app.patients (id, clinic_id, patient_number, full_name, name_search, created_by)
      values (${p2}, ${A.clinic}, 1002, 'P Two', 'p two', ${A.u1})`;
    await as({ clinic: A.clinic }, async (tx) => {
      await tx`update app.visits set status = 'waiting', position = 1, doctor_id = ${A.m2}, queue_day_id = ${queueDayA}`;
      await tx`insert into app.visits (id, clinic_id, visit_number, patient_id, doctor_id, queue_day_id, visit_type,
          status, position, clinic_date, registered_at, created_by)
        values (${v2}, ${A.clinic}, 1002, ${p2}, ${A.m2}, ${queueDayA}, 'walk_in', 'waiting', 2, '2026-12-25', now(), ${A.u1})`;
      await tx`update app.visits set position = 3 - position`;
      const rows = await tx`select id from app.visits order by position`;
      expect(rows.map((r) => r.id)).toEqual([v2, A.visit]);
    });
    await expect(
      as({ clinic: A.clinic }, (tx) => tx`update app.visits set position = 1`),
    ).rejects.toThrow(/visits_waiting_position_excl/);
    await expect(
      as(
        { clinic: A.clinic },
        (tx) => tx`update app.visits set status = 'consulting', position = null`,
      ),
    ).rejects.toThrow(/visits_one_consulting_per_queue_day/);
  });

  it("appointments: patient, doctor and visit must be of the same clinic", async () => {
    const book = (over: { clinic?: string; patient?: string; doctor?: string; at?: string }) =>
      as(
        { clinic: A.clinic },
        (
          tx,
        ) => tx`insert into app.appointments (id, clinic_id, patient_id, doctor_id, starts_at, slot_minutes, clinic_date, created_by)
          values (${newId()}, ${over.clinic ?? A.clinic}, ${over.patient ?? A.patient}, ${over.doctor ?? A.m2},
            ${over.at ?? "2030-01-03T05:00:00Z"}, 10, '2030-01-03', ${A.u1})`,
      );
    await expect(book({ clinic: B.clinic })).rejects.toThrow(/row-level security/);
    await expect(book({ patient: B.patient })).rejects.toThrow(/appointments_patient_fkey/);
    await expect(book({ doctor: A.m1 })).rejects.toThrow(/appointments_doctor_fkey/); // not a doctor
    await expect(book({ at: "2030-01-02T05:00:00Z" })).rejects.toThrow(
      /appointments_doctor_id_starts_at_key/,
    );
    await expect(
      as(
        { clinic: B.clinic },
        (tx) =>
          tx`update app.visits set visit_type = 'appointment', appointment_id = ${appointmentA}`,
      ),
    ).rejects.toThrow(/visits_appointment_fkey/);
    await expect(
      as(
        { clinic: A.clinic },
        (
          tx,
        ) => tx`insert into app.appointment_events (id, clinic_id, appointment_id, kind, cause_visit_id, actor_id)
          values (${newId()}, ${A.clinic}, ${appointmentA}, 'status', ${B.visit}, ${A.u1})`,
      ),
    ).rejects.toThrow(/appointment_events_cause_visit_fkey/);
  });

  it("appointments: the status goes with its times, and a flag only with Scheduled", async () => {
    const bad = (q: (tx: postgres.TransactionSql) => unknown, name: RegExp) =>
      expect(as({ clinic: A.clinic }, async (tx) => q(tx))).rejects.toThrow(name);
    await bad(
      (tx) => tx`update app.appointments set status = 'arrived'`,
      /appointments_status_check/,
    );
    await bad(
      (tx) => tx`update app.appointments set status = 'cancelled', cancelled_at = now()`,
      /appointments_status_check/,
    );
    await bad(
      (tx) =>
        tx`update app.appointments set status = 'no_show', no_show_at = now(), attention_reason = 'clinic_closed'`,
      /appointments_attention_check/,
    );
    await bad(
      (tx) => tx`update app.visits set visit_type = 'appointment'`,
      /visits_appointment_check/,
    );
  });

  it("a doctor has one active date exception per date", async () => {
    await expect(
      as(
        { clinic: A.clinic },
        (
          tx,
        ) => tx`insert into app.doctor_date_exceptions (id, clinic_id, doctor_id, date, kind, created_by)
          values (${newId()}, ${A.clinic}, ${A.m2}, '2030-01-01', 'unavailable', ${A.u1})`,
      ),
    ).rejects.toThrow(/doctor_date_exceptions_doctor_id_date_key/);
  });

  it("follow-ups and documents stay with one patient of one clinic", async () => {
    const [other, visitOfOther] = [newId(), newId()];
    await admin`insert into app.patients (id, clinic_id, patient_number, full_name, name_search, created_by)
      values (${other}, ${A.clinic}, 9001, 'Other', 'other', ${A.u1})`;
    await admin`insert into app.visits (id, clinic_id, visit_number, patient_id, visit_type, status, clinic_date, registered_at, created_by)
      values (${visitOfOther}, ${A.clinic}, 9001, ${other}, 'walk_in', 'registered', '2026-12-25', now(), ${A.u1})`;
    const set = (assignment: string, table: string, id: string) =>
      as({ clinic: A.clinic }, (tx) =>
        tx.unsafe(`update app.${table} set ${assignment} = $1`, [id]),
      );
    for (const visit of [B.visit, visitOfOther]) {
      await expect(set("source_visit_id", "follow_ups", visit)).rejects.toThrow(
        /follow_ups_source_visit_fkey/,
      );
      await expect(set("resulting_visit_id", "follow_ups", visit)).rejects.toThrow(
        /follow_ups_resulting_visit_fkey/,
      );
      await expect(set("visit_id", "documents", visit)).rejects.toThrow(/documents_visit_fkey/);
    }
    await expect(set("patient_id", "follow_ups", B.patient)).rejects.toThrow(
      /follow_ups_patient_fkey/,
    );
    await expect(set("patient_id", "documents", B.patient)).rejects.toThrow(
      /documents_patient_fkey/,
    );
    await expect(set("assigned_doctor_id", "follow_ups", A.m1)).rejects.toThrow(
      /follow_ups_assigned_doctor_fkey/, // not a doctor
    );
    // The appointment is this patient's: allowed, until it is the other patient's.
    await set("appointment_id", "follow_ups", appointmentA);
    await expect(set("patient_id", "follow_ups", other)).rejects.toThrow(
      /follow_ups_appointment_fkey/,
    );
    await admin`delete from app.visits where id = ${visitOfOther}`;
    await admin`delete from app.patients where id = ${other}`;
  });

  it("a follow-up's status goes with its times, and an error with who and why", async () => {
    const bad = (statement: string, name: RegExp) =>
      expect(as({ clinic: A.clinic }, (tx) => tx.unsafe(statement))).rejects.toThrow(name);
    await bad("update app.follow_ups set status = 'completed'", /follow_ups_status_check/);
    await bad("update app.follow_ups set cancel_reason = 'x'", /follow_ups_status_check/);
    await bad(
      "update app.follow_ups set status = 'completed', completed_at = now(), completed_by_visit = true",
      /follow_ups_completed_by_visit_check/,
    );
    await bad("update app.documents set error_at = now()", /documents_error_check/);
  });

  it("visit and appointment history is append-only", async () => {
    for (const t of [
      "visit_status_events",
      "visit_queue_events",
      "appointment_events",
      "follow_up_events",
      "document_events",
      "document_files",
    ]) {
      await expect(
        as({ clinic: A.clinic }, (tx) => tx.unsafe(`update app.${t} set clinic_id = clinic_id`)),
      ).rejects.toThrow(/permission denied/);
    }
  });

  it("notes are append-only, numbered once per visit, and stay inside the clinic", async () => {
    const add = (visitId: string, entryNumber: number, body = "Text") =>
      as(
        { clinic: A.clinic },
        (tx) =>
          tx`insert into app.consultation_notes (id, clinic_id, visit_id, doctor_id, entry_number, body)
             values (${newId()}, ${A.clinic}, ${visitId}, ${A.m2}, ${entryNumber}, ${body})`,
      );
    await expect(
      as({ clinic: A.clinic }, (tx) => tx`update app.consultation_notes set body = 'x'`),
    ).rejects.toThrow(/permission denied/);
    await expect(add(A.visit, 1)).rejects.toThrow(/consultation_notes_visit_id_entry_number_key/);
    await expect(add(B.visit, 1)).rejects.toThrow(/consultation_notes_visit_fkey/);
    await expect(add(A.visit, 2, "")).rejects.toThrow(/consultation_notes_body_check/);
  });

  it("DELETE and TRUNCATE are permission denied", async () => {
    for (const t of TENANT_TABLES) {
      await expect(
        as({ clinic: A.clinic }, (tx) => tx.unsafe(`delete from app.${t}`)),
      ).rejects.toThrow(/permission denied/);
      await expect(api.unsafe(`truncate app.${t}`)).rejects.toThrow(/permission denied/);
    }
  });
});
