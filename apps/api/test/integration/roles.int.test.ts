import { Problem } from "@oneswasth/shared";
import { beforeAll, describe, expect, it } from "vitest";
import { anyRole, requireRole } from "../../src/plugins/auth";
import type { FixtureClinic } from "./helpers/fixtures";
import { useApiSuite } from "./helpers/suite";
import { routeKey, routeKeys } from "./helpers/test-app";

type Who = "receptionist" | "doctor" | "owner" | "ownerDoctor";
const WHO: Who[] = ["receptionist", "doctor", "owner", "ownerDoctor"];
type Expect = number | "forbidden";

type Row = {
  method: "GET" | "PATCH" | "POST";
  url: string;
  payload?: object;
  /** Values for `:param` placeholders in `url`. */
  path?: Record<string, string>;
  /** What each role gets. `"forbidden"` is 403 with code `forbidden`. A number is the status. */
  expect: Record<Who, Expect>;
};

const everyone = (status: number): Record<Who, Expect> => ({
  receptionist: status,
  doctor: status,
  owner: status,
  ownerDoctor: status,
});

/** Owner and owner + doctor get `status`; receptionist and doctor-only are forbidden. */
const ownerOnly = (status: number): Record<Who, Expect> => ({
  receptionist: "forbidden",
  doctor: "forbidden",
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
  { method: "GET", url: "/v1/me", expect: everyone(200) },
  { method: "PATCH", url: "/v1/me", payload: { preferredLanguage: "en" }, expect: everyone(200) },
  { method: "POST", url: "/v1/me/password", payload: {}, expect: everyone(400) },
  // P2 clinic setup. Owner-only writes are sent an empty body, so they stop at validation (400):
  // getting past the pipeline is the point, not changing the clinic.
  { method: "GET", url: "/v1/clinic", expect: everyone(200) },
  { method: "PATCH", url: "/v1/clinic", payload: {}, expect: ownerOnly(400) },
  { method: "PATCH", url: "/v1/clinic/settings", payload: {}, expect: ownerOnly(400) },
  { method: "GET", url: "/v1/clinic/hours", expect: everyone(200) },
  { method: "PATCH", url: "/v1/clinic/hours", payload: {}, expect: ownerOnly(400) },
  { method: "GET", url: "/v1/clinic/date-exceptions", expect: everyone(200) },
  { method: "POST", url: "/v1/clinic/date-exceptions", payload: {}, expect: ownerOnly(400) },
  {
    method: "POST",
    url: "/v1/clinic/date-exceptions/:exceptionId/cancel",
    path: { exceptionId: "019f0000-0000-7000-8000-000000000000" },
    expect: ownerOnly(404),
  },
  { method: "GET", url: "/v1/clinic/setup", expect: ownerOnly(200) },
  // P2 staff. Commands and edits address an id that does not exist, so an allowed caller gets 404
  // (past the pipeline and validation); everyone else is stopped by the role check first.
  { method: "GET", url: "/v1/doctors", expect: everyone(200) },
  {
    method: "GET",
    url: "/v1/doctors/:doctorId",
    path: { doctorId: "019f0000-0000-7000-8000-000000000000" },
    expect: everyone(404),
  },
  {
    method: "PATCH",
    url: "/v1/doctors/:doctorId",
    path: { doctorId: "019f0000-0000-7000-8000-000000000000" },
    payload: { expectedVersion: 1, room: "R1" },
    expect: ownerOnly(404),
  },
  {
    method: "PATCH",
    url: "/v1/doctors/:doctorId/schedule",
    path: { doctorId: "019f0000-0000-7000-8000-000000000000" },
    payload: { expectedVersion: 1, blocks: [] },
    expect: ownerOnly(404),
  },
  {
    method: "GET",
    url: "/v1/doctors/:doctorId/deactivation-impact",
    path: { doctorId: "019f0000-0000-7000-8000-000000000000" },
    expect: ownerOnly(404),
  },
  {
    method: "POST",
    url: "/v1/doctors/:doctorId/deactivate",
    path: { doctorId: "019f0000-0000-7000-8000-000000000000" },
    expect: ownerOnly(404),
  },
  {
    method: "POST",
    url: "/v1/doctors/:doctorId/reactivate",
    path: { doctorId: "019f0000-0000-7000-8000-000000000000" },
    expect: ownerOnly(404),
  },
  { method: "GET", url: "/v1/receptionists", expect: everyone(200) },
  {
    method: "POST",
    url: "/v1/receptionists/:receptionistId/deactivate",
    path: { receptionistId: "019f0000-0000-7000-8000-000000000000" },
    expect: ownerOnly(404),
  },
  {
    method: "POST",
    url: "/v1/receptionists/:receptionistId/reactivate",
    path: { receptionistId: "019f0000-0000-7000-8000-000000000000" },
    expect: ownerOnly(404),
  },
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

const suite = useApiSuite({
  extend: (x) => {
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
  },
});
let clinic: FixtureClinic<Who>;

beforeAll(async () => {
  clinic = await suite.fx.seedClinic({
    users: {
      receptionist: { roles: ["receptionist"] },
      doctor: { roles: ["doctor"] },
      owner: { roles: ["owner"] },
      ownerDoctor: { roles: ["owner", "doctor"] },
    },
  });
});

describe("role matrix", () => {
  it("has a row for every /v1 route (a new route must state its authorization)", () => {
    const covered = new Set(MATRIX.map((r) => routeKey(r.method, r.url)));
    expect(routeKeys(suite.routes).filter((k) => !covered.has(k))).toEqual([]);
    const served = new Set(routeKeys(suite.routes));
    expect([...covered].filter((k) => !served.has(k))).toEqual([]);
  });

  const cases = MATRIX.flatMap((row) =>
    WHO.map((who) => ({ row, who, label: `${row.method} ${row.url} as ${who}` })),
  );

  it.each(cases)("$label", async ({ row, who }) => {
    const want = row.expect[who];
    const res = await suite.app.inject({
      method: row.method,
      url: row.url.replace(/:(\w+)/g, (_m, name: string) => row.path?.[name] ?? ""),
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
      const res = await suite.app.inject({
        method: "GET",
        url,
        headers: { authorization: `Bearer ${clinic.users.ownerDoctor.token}` },
      });
      expect(res.statusCode).toBe(200);
    }
  });

  it("a role denial is the last step: a signed-out call is 401, not 403", async () => {
    const res = await suite.app.inject({ method: "GET", url: "/v1/_test/owner" });
    expect(res.statusCode).toBe(401);
  });
});
