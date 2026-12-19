import { newId } from "@oneswasth/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getDb, initDb } from "../../src/db/client";
import { withAdminTx } from "../../src/db/with-admin-tx";
import { type ClinicCtx, withClinicTx } from "../../src/db/with-clinic-tx";
import { URLS } from "./env";

beforeAll(() => initDb(URLS.api, { max: 5 }));
afterAll(() => closeDb());

const userCtx = (clinicId: string, userId: string | null = newId()): ClinicCtx => ({
  clinicId,
  userId,
  roles: ["doctor"],
  actorKind: "user",
});

const setting = (tx: { execute: (q: ReturnType<typeof sql>) => Promise<unknown> }) =>
  tx.execute(
    sql`select current_setting('app.clinic_id', true) as c, current_setting('app.user_id', true) as u`,
  ) as Promise<Array<{ c: string | null; u: string | null }>>;

describe("withClinicTx", () => {
  it("sets context inside the tx and it does not leak after commit", async () => {
    const ctx = userCtx(newId());
    const inside = await withClinicTx(ctx, async (tx) => (await setting(tx))[0]);
    expect(inside).toEqual({ c: ctx.clinicId, u: ctx.userId });

    // Same pool, no context: value must be empty/null (transaction-local).
    const after = (await setting(getDb()))[0];
    expect(after?.c ?? "").toBe("");
    expect(after?.u ?? "").toBe("");
  });

  it("app.current_clinic_id() reflects the context, and is null outside", async () => {
    const clinicId = newId();
    const inside = await withClinicTx(userCtx(clinicId), async (tx) => {
      const r = (await tx.execute(sql`select app.current_clinic_id() as id`)) as Array<{
        id: string | null;
      }>;
      return r[0]?.id;
    });
    expect(inside).toBe(clinicId);
    const r = (await getDb().execute(sql`select app.current_clinic_id() as id`)) as Array<{
      id: string | null;
    }>;
    expect(r[0]?.id).toBeNull();
  });

  it("concurrent transactions each see their own clinic", async () => {
    const ids = Array.from({ length: 8 }, () => newId());
    const seen = await Promise.all(
      ids.map((clinicId) =>
        withClinicTx(userCtx(clinicId), async (tx) => {
          await tx.execute(sql`select pg_sleep(0.05)`);
          return (await setting(tx))[0]?.c;
        }),
      ),
    );
    expect(seen).toEqual(ids);
  });

  it("leaves app.user_id unset when userId is null", async () => {
    const seen = await withClinicTx(userCtx(newId(), null), async (tx) => (await setting(tx))[0]);
    expect(seen?.u ?? "").toBe("");
    expect(seen?.c).toBeTruthy();
  });

  it("withAdminTx sets the clinic, and the user only when given", async () => {
    const clinicId = newId();
    const userId = newId();
    const clinicOnly = await withAdminTx({ clinicId }, async (tx) => (await setting(tx))[0]);
    expect(clinicOnly).toMatchObject({ c: clinicId });
    expect(clinicOnly?.u ?? "").toBe("");
    const both = await withAdminTx({ clinicId, userId }, async (tx) => (await setting(tx))[0]);
    expect(both).toEqual({ c: clinicId, u: userId });
  });
});
