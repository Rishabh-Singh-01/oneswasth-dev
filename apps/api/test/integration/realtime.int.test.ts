import { newId } from "@oneswasth/shared";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { URLS } from "./env";
import { rawSeed } from "./helpers/raw-seed";

const seed = rawSeed();
const { admin } = seed;
const api = postgres(URLS.api, { max: 1, prepare: false, onnotice: () => undefined });

let clinicA: string;
let clinicB: string;
let member: string;
let left: string;
let outsider: string;

beforeAll(async () => {
  clinicA = await seed.clinic({ subscription: "active" });
  clinicB = await seed.clinic({ subscription: "active" });
  member = await seed.user();
  left = await seed.user();
  outsider = await seed.user();
  await seed.member(clinicA, member, "receptionist");
  await seed.member(clinicA, left, "doctor", "deactivated");
  await seed.member(clinicB, outsider, "owner");
});
afterAll(async () => {
  await admin`delete from realtime.messages where topic in ${admin([clinicA, clinicB].map((c) => `clinic:${c}`))}`;
  await api.end({ timeout: 2 });
  await seed.cleanup();
});

const messagesOf = (clinicId: string) =>
  admin`select event, private, payload from realtime.messages where topic = ${`clinic:${clinicId}`}`;

/** Sends a signal as app_api in a transaction of clinic `clinicId`, then runs `after`. */
const signal = (clinicId: string, id: string, after?: () => never) =>
  api.begin(async (tx) => {
    await tx`select set_config('app.clinic_id', ${clinicId}, true)`;
    await tx`select live.signal('visit', ${id}, null)`;
    after?.();
  });

describe("live.signal", () => {
  // realtime.send swallows its errors, so only the stored row proves that a signal was sent.
  it("writes one private message with ids only, to the clinic of the transaction", async () => {
    const id = newId();
    await signal(clinicA, id);
    const rows = await messagesOf(clinicA);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ event: "changed", private: true });
    expect(rows[0]?.payload).toMatchObject({ entity: "visit", entityId: id, doctorId: null });
    expect(await messagesOf(clinicB)).toHaveLength(0);
  });

  it("sends nothing when the transaction rolls back", async () => {
    const rollback = signal(clinicB, newId(), () => {
      throw new Error("rollback");
    });
    await expect(rollback).rejects.toThrow("rollback");
    expect(await messagesOf(clinicB)).toHaveLength(0);
  });

  it("needs a clinic context", async () => {
    await expect(api`select live.signal('visit', ${newId()}, null)`).rejects.toThrow(
      /needs a clinic context/,
    );
  });

  it("is the only way in: app_api cannot use realtime itself", async () => {
    await expect(
      api`insert into realtime.messages (topic, extension) values ('clinic:x', 'broadcast')`,
    ).rejects.toThrow(/permission denied/);
  });
});

/** Runs `fn` as the browser's role with the user's token claims, as Realtime does. */
const asBrowser = <T>(userId: string, topic: string, fn: (tx: postgres.TransactionSql) => T) =>
  admin.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userId })}, true),
                    set_config('realtime.topic', ${topic}, true)`;
    await tx`set local role authenticated`;
    return fn(tx);
  });

const canJoin = async (userId: string, topic: string) => {
  const rows = await asBrowser(userId, topic, (tx) => tx`select live.can_join(${topic}) as ok`);
  return (rows as unknown as { ok: boolean }[])[0]?.ok;
};

describe("live.can_join", () => {
  it("lets an active member listen to their own clinic only", async () => {
    expect(await canJoin(member, `clinic:${clinicA}`)).toBe(true);
    expect(await canJoin(member, `clinic:${clinicB}`)).toBe(false);
    expect(await canJoin(outsider, `clinic:${clinicA}`)).toBe(false);
  });

  it("refuses a deactivated member, an unknown user and a malformed topic", async () => {
    expect(await canJoin(left, `clinic:${clinicA}`)).toBe(false);
    expect(await canJoin(newId(), `clinic:${clinicA}`)).toBe(false);
    for (const topic of ["", "clinic:", "clinic:x", clinicA, "clinic:%"]) {
      expect(await canJoin(member, topic)).toBe(false);
    }
  });

  it("refuses everyone while the clinic is suspended or inactive", async () => {
    await admin`update app.clinics set suspended_at = now(), suspension_reason = 't' where id = ${clinicB}`;
    expect(await canJoin(outsider, `clinic:${clinicB}`)).toBe(false);
    await admin`update app.clinics set suspended_at = null, suspension_reason = null, subscription_status = 'inactive' where id = ${clinicB}`;
    expect(await canJoin(outsider, `clinic:${clinicB}`)).toBe(false);
    await admin`update app.clinics set subscription_status = 'active' where id = ${clinicB}`;
  });

  it("the policy shows messages to members and nobody else, and lets no browser send", async () => {
    const topic = `clinic:${clinicA}`;
    const read = (userId: string) =>
      asBrowser(userId, topic, (tx) => tx`select id from realtime.messages where topic = ${topic}`);
    expect((await read(member)).length).toBeGreaterThan(0);
    expect(await read(outsider)).toHaveLength(0);
    await expect(
      asBrowser(
        member,
        topic,
        (tx) => tx`insert into realtime.messages (topic, extension) values (${topic}, 'broadcast')`,
      ),
    ).rejects.toThrow(/row-level security/);
  });
});
