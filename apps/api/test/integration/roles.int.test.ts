import { Problem } from "@oneswasth/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../../src/app";
import { closeDb, initDb } from "../../src/db/client";
import { anyRole, requireRole } from "../../src/plugins/auth";
import { URLS } from "./env";
import { createFixtures, type FixtureClinic } from "./helpers/fixtures";
import { type CollectedRoute, makeTestApp, routeKey, routeKeys } from "./helpers/test-app";

type Who = "receptionist" | "doctor" | "owner" | "ownerDoctor";
const WHO: Who[] = ["receptionist", "doctor", "owner", "ownerDoctor"];
type Expect = number | "forbidden";

type Row = {
  method: "GET" | "PATCH" | "POST";
  url: string;
  payload?: object;
  /** What each role gets. `"forbidden"` is 403 with code `forbidden`. A number is the status. */
  expect: Record<Who, Expect>;
};

const everyone = (status: number): Record<Who, Expect> => ({
  receptionist: status,
  doctor: status,
  owner: status,
  ownerDoctor: status,
});

/**
 * Route x role table. Every `/v1` route must have a row (checked below), so a new route forces
 * its authorization to be stated. It grows into the PROJECT_SUMMARY §7 matrix in later phases.
 * Own-account routes are open to every role; `POST /v1/me/password` is sent an empty body so it
 * stops at validation (400): getting past the pipeline is the point, not changing a password.
 */
const MATRIX: Row[] = [
  { method: "GET", url: "/v1/hello", expect: everyone(200) },
  { method: "GET", url: "/v1/me", expect: everyone(200) },
  { method: "PATCH", url: "/v1/me", payload: { preferredLanguage: "en" }, expect: everyone(200) },
  { method: "POST", url: "/v1/me/password", payload: {}, expect: everyone(400) },
  // Test-only routes that stand in for the real role-guarded routes of later phases.
  {
    method: "GET",
    url: "/v1/_test/owner",
    expect: { receptionist: "forbidden", doctor: "forbidden", owner: 200, ownerDoctor: 200 },
  },
  {
    method: "GET",
    url: "/v1/_test/doctor",
    expect: { receptionist: "forbidden", doctor: 200, owner: "forbidden", ownerDoctor: 200 },
  },
  {
    method: "GET",
    url: "/v1/_test/receptionist",
    expect: {
      receptionist: 200,
      doctor: "forbidden",
      owner: "forbidden",
      ownerDoctor: "forbidden",
    },
  },
  {
    method: "GET",
    url: "/v1/_test/owner-or-doctor",
    expect: { receptionist: "forbidden", doctor: 200, owner: 200, ownerDoctor: 200 },
  },
  { method: "GET", url: "/v1/_test/any", expect: everyone(200) },
];

const fx = createFixtures();
let app: App;
let routes: CollectedRoute[];
let clinic: FixtureClinic<Who>;

beforeAll(async () => {
  initDb(URLS.api, { max: 5 });
  ({ app, routes } = await makeTestApp((x) => {
    x.get("/v1/_test/owner", { config: { access: requireRole("owner") } }, async () => ({ ok: 1 }));
    x.get("/v1/_test/doctor", { config: { access: requireRole("doctor") } }, async () => ({
      ok: 1,
    }));
    x.get(
      "/v1/_test/receptionist",
      { config: { access: requireRole("receptionist") } },
      async () => ({ ok: 1 }),
    );
    x.get(
      "/v1/_test/owner-or-doctor",
      { config: { access: requireRole("owner", "doctor") } },
      async () => ({ ok: 1 }),
    );
    x.get("/v1/_test/any", { config: { access: anyRole } }, async () => ({ ok: 1 }));
  }));
  clinic = await fx.seedClinic({
    users: {
      receptionist: { roles: ["receptionist"] },
      doctor: { roles: ["doctor"] },
      owner: { roles: ["owner"] },
      ownerDoctor: { roles: ["owner", "doctor"] },
    },
  });
});
afterAll(async () => {
  await app.close();
  await closeDb();
  await fx.cleanup();
});

describe("role matrix", () => {
  it("has a row for every /v1 route (a new route must state its authorization)", () => {
    const covered = new Set(MATRIX.map((r) => routeKey(r.method, r.url)));
    expect(routeKeys(routes).filter((k) => !covered.has(k))).toEqual([]);
    const served = new Set(routeKeys(routes));
    expect([...covered].filter((k) => !served.has(k))).toEqual([]);
  });

  const cases = MATRIX.flatMap((row) =>
    WHO.map((who) => ({ row, who, label: `${row.method} ${row.url} as ${who}` })),
  );

  it.each(cases)("$label", async ({ row, who }) => {
    const want = row.expect[who];
    const res = await app.inject({
      method: row.method,
      url: row.url,
      headers: { authorization: `Bearer ${clinic.users[who].token}` },
      ...(row.payload ? { payload: row.payload } : {}),
    });
    if (want === "forbidden") {
      expect(res.statusCode).toBe(403);
      expect(Problem.parse(res.json()).code).toBe("forbidden");
    } else {
      expect(res.statusCode).toBe(want);
    }
  });

  it("owner + doctor passes both an owner-only and a doctor-only route", async () => {
    for (const url of ["/v1/_test/owner", "/v1/_test/doctor"]) {
      const res = await app.inject({
        method: "GET",
        url,
        headers: { authorization: `Bearer ${clinic.users.ownerDoctor.token}` },
      });
      expect(res.statusCode).toBe(200);
    }
  });

  it("a role denial is the last step: a signed-out call is 401, not 403", async () => {
    const res = await app.inject({ method: "GET", url: "/v1/_test/owner" });
    expect(res.statusCode).toBe(401);
  });
});
