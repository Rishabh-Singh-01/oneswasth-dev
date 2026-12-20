import { PgBoss } from "pg-boss";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { URLS } from "./env";

let boss: PgBoss;
const admin = postgres(URLS.admin, { max: 1 });

beforeAll(async () => {
  boss = new PgBoss({
    connectionString: URLS.worker,
    schema: "pgboss",
    createSchema: false,
    application_name: "oneswasth-worker-test",
  });
  boss.on("error", () => undefined);
  await boss.start();
});
afterAll(async () => {
  await boss.stop({ graceful: false });
  await admin.end({ timeout: 2 });
});

describe("worker smoke", () => {
  it("pg-boss starts as app_worker and the pgboss schema is owned by app_worker", async () => {
    const [row] = await admin`
      select pg_get_userbyid(nspowner) as owner from pg_namespace where nspname = 'pgboss'`;
    expect(row?.owner).toBe("app_worker");
    const [t] = await admin`select count(*)::int as n from pg_tables where schemaname = 'pgboss'`;
    expect(t?.n).toBeGreaterThan(0);
  });

  it("can create a queue and send a job", async () => {
    await boss.createQueue("test.smoke");
    const id = await boss.send("test.smoke", { ok: true });
    expect(id).toBeTruthy();
  });
});
