import { newId } from "@oneswasth/shared";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { URLS } from "./env";
import { TENANT_TABLES } from "./helpers/raw-seed";

// owner creates the probe; api connects as the runtime role; admin is used for SET ROLE checks.
const owner = postgres(URLS.owner, { max: 1, onnotice: () => undefined });
const api = postgres(URLS.api, { max: 1, prepare: false, onnotice: () => undefined });
const admin = postgres(URLS.admin, { max: 1, onnotice: () => undefined });

const clinicA = newId();
const clinicB = newId();

beforeAll(async () => {
  await owner`drop table if exists app._probe`;
  await owner`create table app._probe (clinic_id uuid not null, v text not null)`;
  await owner`insert into app._probe values (${clinicA}, 'a1'), (${clinicA}, 'a2'), (${clinicB}, 'b1')`;
  await owner`alter table app._probe enable row level security`;
  await owner`alter table app._probe force row level security`;
  await owner`create policy tenant on app._probe using (clinic_id = app.current_clinic_id()) with check (clinic_id = app.current_clinic_id())`;
});
afterAll(async () => {
  await owner`drop table if exists app._probe`;
  await Promise.all([
    owner.end({ timeout: 2 }),
    api.end({ timeout: 2 }),
    admin.end({ timeout: 2 }),
  ]);
});

describe("RLS plumbing as app_api", () => {
  it("default privileges let app_api read the probe; no context -> 0 rows", async () => {
    const rows = await api`select * from app._probe`;
    expect(rows).toHaveLength(0);
  });

  it("with clinic A context, only A's rows are visible", async () => {
    const rows = await api.begin(async (tx) => {
      await tx`select set_config('app.clinic_id', ${clinicA}, true)`;
      return tx`select v from app._probe order by v`;
    });
    expect(rows.map((r) => r.v)).toEqual(["a1", "a2"]);
  });

  it("cannot write another clinic's rows (WITH CHECK)", async () => {
    await expect(
      api.begin(async (tx) => {
        await tx`select set_config('app.clinic_id', ${clinicA}, true)`;
        await tx`insert into app._probe values (${clinicB}, 'x')`;
      }),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("lockdown", () => {
  it("app_api cannot CREATE TABLE in app", async () => {
    await expect(api`create table app._nope (id int)`).rejects.toThrow(/permission denied/);
  });

  it.each(["anon", "authenticated"])("%s gets permission denied on schema app", async (role) => {
    await expect(
      admin.begin(async (tx) => {
        await tx.unsafe(`set local role ${role}`);
        await tx`select * from app._probe`;
      }),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("pg_trgm", () => {
  it("app_api can call similarity() in the extensions schema (the duplicate check needs it)", async () => {
    const [row] = await api`select extensions.similarity('ramesh patil', 'ramesh patil') as s`;
    expect(row?.s).toBe(1);
  });
});

describe("no hard deletes by default", () => {
  it("default privileges for app_owner in schema app grant no DELETE to the runtime roles", async () => {
    const rows = await admin<{ grantee: string; privilege: string }[]>`
      select r.rolname as grantee, a.privilege_type as privilege
      from pg_default_acl d
      join pg_namespace n on n.oid = d.defaclnamespace and n.nspname = 'app'
      join pg_roles o on o.oid = d.defaclrole and o.rolname = 'app_owner'
      cross join lateral aclexplode(d.defaclacl) a
      join pg_roles r on r.oid = a.grantee
      where d.defaclobjtype = 'r' and r.rolname in ('app_api', 'app_worker')`;
    expect(rows.length).toBeGreaterThan(0); // the runtime roles still get SELECT/INSERT/UPDATE
    expect(rows.filter((r) => r.privilege === "DELETE" || r.privilege === "TRUNCATE")).toEqual([]);
  });

  it("no table in schema app grants DELETE or TRUNCATE to the runtime roles", async () => {
    const rows = await admin<{ table_name: string; grantee: string; privilege_type: string }[]>`
      select table_name, grantee, privilege_type
      from information_schema.role_table_grants
      where table_schema = 'app'
        and grantee in ('app_api', 'app_worker')
        and privilege_type in ('DELETE', 'TRUNCATE')
        and table_name <> '_probe'`;
    expect(rows).toEqual([]);
  });
});

describe("the worker has no rights on clinic data (P8 grants what reminders need)", () => {
  it("no table of schema app is open to app_worker, by grant or by default", async () => {
    const granted = await admin`
      select table_name, privilege_type from information_schema.role_table_grants
      where table_schema = 'app' and grantee = 'app_worker'`;
    expect(granted).toEqual([]);
    const defaults = await admin`
      select d.defaclobjtype, a.privilege_type
      from pg_default_acl d
      join pg_namespace n on n.oid = d.defaclnamespace and n.nspname = 'app'
      cross join lateral aclexplode(d.defaclacl) a
      join pg_roles r on r.oid = a.grantee and r.rolname = 'app_worker'
      where d.defaclobjtype in ('r', 'S')`;
    expect(defaults).toEqual([]);
  });

  it("reading notes as app_worker is refused", async () => {
    const worker = postgres(URLS.worker, { max: 1, onnotice: () => undefined });
    try {
      await expect(worker`select 1 from app.consultation_notes`).rejects.toThrow(
        /permission denied/,
      );
    } finally {
      await worker.end({ timeout: 2 });
    }
  });
});

describe("RLS is enabled and forced on every tenant table", () => {
  it("every app table with a clinic_id column has RLS enabled and forced", async () => {
    const rows = await admin<
      { table_name: string; relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`
      select c.relname as table_name, c.relrowsecurity, c.relforcerowsecurity
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'app'
      join information_schema.columns col
        on col.table_schema = 'app' and col.table_name = c.relname and col.column_name = 'clinic_id'
      where c.relkind = 'r' and c.relname <> '_probe'`;
    const tables = rows.map((r) => r.table_name);
    for (const t of TENANT_TABLES) {
      expect(tables).toContain(t);
    }
    expect(rows.filter((r) => !(r.relrowsecurity && r.relforcerowsecurity))).toEqual([]);
  });
});
