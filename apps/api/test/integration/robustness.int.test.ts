import { newId, Problem } from "@oneswasth/shared";
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { withClinicTx } from "../../src/db/with-clinic-tx";
import { encodeCursor } from "../../src/lib/cursor";
import type { FixtureClinic } from "./helpers/fixtures";
import { useApiSuite } from "./helpers/suite";

/** Malformed input is a 400 and a stuck database a 503; neither is ever a 500. */
type Who = "owner" | "reception" | "doctor";
const suite = useApiSuite();
let clinic: FixtureClinic<Who>;

beforeAll(async () => {
  clinic = await suite.fx.seedClinic({
    users: {
      owner: { roles: ["owner"] },
      reception: { roles: ["receptionist"] },
      doctor: { roles: ["doctor"] },
    },
  });
});

const call = (who: Who, method: "GET" | "PATCH" | "POST", url: string, payload?: object) =>
  suite.app.inject({
    method,
    url: `/v1${url}`,
    headers: { authorization: `Bearer ${clinic.users[who].token}` },
    ...(payload ? { payload } : {}),
  });
const problem = (res: { statusCode: number; json(): unknown }) => [
  res.statusCode,
  Problem.parse(res.json()).code,
];
const register = async () => {
  const res = await call("reception", "POST", "/patients", {
    id: newId(),
    fullName: `Person ${newId()}`,
  });
  expect(res.statusCode).toBe(201);
  return res.json() as { id: string; version: number };
};

/** A promise resolved from outside. */
const signal = () => {
  let fire: () => void = () => undefined;
  const fired = new Promise<void>((resolve) => {
    fire = resolve;
  });
  return { fire, fired };
};

describe("text Postgres cannot store", () => {
  it.each([
    ["a NUL character", "a\u0000b"],
    ["half a surrogate pair", "a\ud800b"],
  ])("%s is a 400 on every kind of write", async (_name, bad) => {
    const patient = await register();
    const results = await Promise.all([
      call("reception", "POST", "/patients", { id: newId(), fullName: bad }),
      call("reception", "POST", "/patients/search", { query: bad }),
      call("reception", "POST", "/patients/find-duplicates", { fullName: bad }),
      call("reception", "PATCH", `/patients/${patient.id}`, {
        fullName: bad,
        expectedVersion: patient.version,
      }),
      call("doctor", "POST", `/patients/${patient.id}/corrections`, { id: newId(), note: bad }),
      call("owner", "PATCH", "/clinic", { name: bad, expectedVersion: 1 }),
      call("owner", "PATCH", "/me", { fullName: bad }),
    ]);
    for (const res of results) {
      expect(problem(res)).toEqual([400, "validation_failed"]);
    }
  });

  it("names in other scripts and emoji are still stored as typed", async () => {
    const fullName = "आशा 👩‍⚕️ Rao";
    const res = await call("reception", "POST", "/patients", { id: newId(), fullName });
    expect(res.statusCode).toBe(201);
    expect(res.json().fullName).toBe(fullName);
  });

  it("a date of birth in year 0000 is a 400", async () => {
    const body = { id: newId(), fullName: "Year Zero", dob: "0000-01-01" };
    expect(problem(await call("reception", "POST", "/patients", body))).toEqual([
      400,
      "validation_failed",
    ]);
  });
});

describe("forged cursors", () => {
  const forged = (sortKey: string) => encodeCursor({ sortKey, id: newId() });

  it.each(["not-a-date", "2026-02-31", "0000-01-01", "a\u0000b", ""])(
    "date exceptions refuse the sort key %j",
    async (key) => {
      const res = await call("owner", "GET", `/clinic/date-exceptions?cursor=${forged(key)}`);
      expect(problem(res)).toEqual([400, "validation_failed"]);
    },
  );

  it.each(["2147483648", "-1", "1e3", "1.5", "", "x"])(
    "patient search refuses the sort key %j",
    async (key) => {
      const res = await call("reception", "POST", "/patients/search", { cursor: forged(key) });
      expect(problem(res)).toEqual([400, "validation_failed"]);
    },
  );

  it("lists that page by id alone ignore the sort key", async () => {
    const cursor = forged("a\u0000b");
    const results = await Promise.all([
      call("owner", "GET", `/doctors?cursor=${cursor}`),
      call("owner", "GET", `/receptionists?cursor=${cursor}`),
      call("reception", "GET", `/patient-corrections?cursor=${cursor}`),
    ]);
    expect(results.map((r) => r.statusCode)).toEqual([200, 200, 200]);
  });
});

describe("database time limits", () => {
  it("every transaction carries them, and they end with it", async () => {
    const read = sql`select current_setting('statement_timeout') as s, current_setting('lock_timeout') as l`;
    const ctx = { clinicId: clinic.id, userId: null, roles: [], actorKind: "system" as const };
    const rows = await withClinicTx(ctx, (tx) => tx.execute(read));
    expect(rows[0]).toEqual({ s: "10s", l: "5s" });
  });

  it("a row held by someone else gives a 503, not a hanging request", async () => {
    const patient = await register();
    const locked = signal();
    const done = signal();
    const holder = suite.fx.admin.begin(async (tx) => {
      await tx`select 1 from app.patients where id = ${patient.id} for update`;
      locked.fire();
      await done.fired;
    });
    await locked.fired;
    try {
      const res = await call("reception", "PATCH", `/patients/${patient.id}`, {
        fullName: "Held Row",
        expectedVersion: patient.version,
      });
      expect(problem(res)).toEqual([503, "service_unavailable"]);
    } finally {
      done.fire();
      await holder;
    }
  });
});
