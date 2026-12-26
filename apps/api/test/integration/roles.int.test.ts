import { Problem } from "@oneswasth/shared";
import { beforeAll, describe, expect, it } from "vitest";
import { anyRole, requireRole } from "../../src/plugins/auth";
import type { FixtureClinic } from "./helpers/fixtures";
import { useApiSuite } from "./helpers/suite";
import { routeKey, routeKeys } from "./helpers/test-app";

type Who = "receptionist" | "doctor" | "owner" | "ownerDoctor";
const WHO: Who[] = ["receptionist", "doctor", "owner", "ownerDoctor"];
type Expect = number | "forbidden" | "clinic_inactive";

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

/** Reception only (the owner has no patient access without another role, PROJECT_SUMMARY §7). */
const receptionOnly = (status: number): Record<Who, Expect> => ({
  receptionist: status,
  doctor: "forbidden",
  owner: "forbidden",
  ownerDoctor: "forbidden",
});
const doctorOnly = (status: number): Record<Who, Expect> => ({
  receptionist: "forbidden",
  doctor: status,
  owner: "forbidden",
  ownerDoctor: status,
});
const receptionAndDoctor = (status: number): Record<Who, Expect> => ({
  ...doctorOnly(status),
  receptionist: status,
});
const MISSING = "019f0000-0000-7000-8000-000000000000";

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
    path: { exceptionId: MISSING },
    expect: ownerOnly(404),
  },
  { method: "GET", url: "/v1/clinic/setup", expect: ownerOnly(200) },
  // P2 staff. Commands and edits address an id that does not exist, so an allowed caller gets 404
  // (past the pipeline and validation); everyone else is stopped by the role check first.
  { method: "GET", url: "/v1/doctors", expect: everyone(200) },
  {
    method: "GET",
    url: "/v1/doctors/:doctorId",
    path: { doctorId: MISSING },
    expect: everyone(404),
  },
  {
    method: "PATCH",
    url: "/v1/doctors/:doctorId",
    path: { doctorId: MISSING },
    payload: { expectedVersion: 1, room: "R1" },
    expect: ownerOnly(404),
  },
  {
    method: "PATCH",
    url: "/v1/doctors/:doctorId/schedule",
    path: { doctorId: MISSING },
    payload: { expectedVersion: 1, blocks: [] },
    expect: ownerOnly(404),
  },
  {
    method: "GET",
    url: "/v1/doctors/:doctorId/deactivation-impact",
    path: { doctorId: MISSING },
    expect: ownerOnly(404),
  },
  {
    method: "POST",
    url: "/v1/doctors/:doctorId/deactivate",
    path: { doctorId: MISSING },
    expect: ownerOnly(404),
  },
  {
    method: "POST",
    url: "/v1/doctors/:doctorId/reactivate",
    path: { doctorId: MISSING },
    expect: ownerOnly(404),
  },
  { method: "GET", url: "/v1/receptionists", expect: everyone(200) },
  {
    method: "POST",
    url: "/v1/receptionists/:receptionistId/deactivate",
    path: { receptionistId: MISSING },
    expect: ownerOnly(404),
  },
  {
    method: "POST",
    url: "/v1/receptionists/:receptionistId/reactivate",
    path: { receptionistId: MISSING },
    expect: ownerOnly(404),
  },
  // P3 patients.
  { method: "POST", url: "/v1/patients/search", payload: {}, expect: receptionAndDoctor(200) },
  { method: "GET", url: "/v1/patients/count", expect: receptionAndDoctor(200) },
  { method: "POST", url: "/v1/patients/find-duplicates", payload: {}, expect: receptionOnly(200) },
  { method: "POST", url: "/v1/patients", payload: {}, expect: receptionOnly(400) },
  {
    method: "GET",
    url: "/v1/patients/:patientId",
    path: { patientId: MISSING },
    expect: receptionAndDoctor(404),
  },
  {
    method: "PATCH",
    url: "/v1/patients/:patientId",
    path: { patientId: MISSING },
    payload: { expectedVersion: 1, fullName: "X" },
    expect: receptionOnly(404),
  },
  {
    method: "POST",
    url: "/v1/patients/:patientId/corrections",
    path: { patientId: MISSING },
    payload: { id: MISSING, note: "X" },
    expect: doctorOnly(404),
  },
  { method: "GET", url: "/v1/patient-corrections", expect: receptionOnly(200) },
  {
    method: "POST",
    url: "/v1/patient-corrections/:correctionId/apply",
    path: { correctionId: MISSING },
    expect: receptionOnly(404),
  },
  {
    method: "POST",
    url: "/v1/patient-corrections/:correctionId/dismiss",
    path: { correctionId: MISSING },
    expect: receptionOnly(404),
  },
  // P4 queue. Commands address a visit that does not exist: 404 is past the role check.
  { method: "GET", url: "/v1/queues/today", expect: receptionOnly(200) },
  { method: "GET", url: "/v1/queues/mine", expect: doctorOnly(200) },
  { method: "GET", url: "/v1/doctor-availability", expect: everyone(200) },
  {
    method: "POST",
    url: "/v1/doctors/:doctorId/availability",
    path: { doctorId: MISSING },
    payload: { status: "absent", expectedStatus: "available" },
    expect: receptionAndDoctor(404),
  },
  { method: "POST", url: "/v1/clinic-day/close", payload: {}, expect: receptionOnly(400) },
  { method: "POST", url: "/v1/clinic-day/reopen", payload: {}, expect: receptionOnly(400) },
  { method: "POST", url: "/v1/visits", payload: {}, expect: receptionOnly(400) },
  ...(
    [
      ["add-to-queue", { doctorId: MISSING }, receptionOnly(404)],
      ["move", { direction: "up", swapWithVisitId: MISSING }, receptionOnly(404)],
      ["reassign", { doctorId: MISSING }, receptionOnly(404)],
      ["cancel", {}, receptionOnly(404)],
      ["correct", { to: "waiting" }, receptionOnly(404)],
      ["start-consulting", { expectedConsultingVisitId: null }, receptionAndDoctor(404)],
      ["complete", {}, receptionAndDoctor(404)],
    ] as const
  ).map(([name, body, expected]) => ({
    method: "POST" as const,
    url: `/v1/visits/:visitId/${name}`,
    path: { visitId: MISSING },
    payload: { expectedVersion: 1, ...body },
    expect: expected,
  })),
  // P5 visit detail and notes.
  {
    method: "GET",
    url: "/v1/visits/:visitId",
    path: { visitId: MISSING },
    expect: receptionAndDoctor(404),
  },
  {
    method: "POST",
    url: "/v1/visits/:visitId/notes",
    path: { visitId: MISSING },
    payload: { id: MISSING, body: "X" },
    expect: doctorOnly(404),
  },
  {
    method: "GET",
    url: "/v1/patients/:patientId/visits",
    path: { patientId: MISSING },
    expect: receptionAndDoctor(404),
  },
  { method: "GET", url: "/v1/patients/recently-seen", expect: doctorOnly(200) },
  // P7 follow-ups. Commands address a follow-up that does not exist.
  { method: "GET", url: "/v1/follow-ups", expect: receptionOnly(200) },
  { method: "GET", url: "/v1/follow-ups/mine", expect: doctorOnly(200) },
  { method: "GET", url: "/v1/follow-ups/count", expect: receptionAndDoctor(200) },
  { method: "POST", url: "/v1/follow-ups", payload: {}, expect: receptionAndDoctor(400) },
  {
    method: "GET",
    url: "/v1/follow-ups/:followUpId",
    path: { followUpId: MISSING },
    expect: receptionAndDoctor(404),
  },
  {
    method: "GET",
    url: "/v1/patients/:patientId/follow-ups",
    path: { patientId: MISSING },
    expect: receptionAndDoctor(404),
  },
  {
    method: "PATCH",
    url: "/v1/follow-ups/:followUpId",
    path: { followUpId: MISSING },
    payload: { expectedVersion: 1, reminderChannel: "none" },
    expect: receptionAndDoctor(404),
  },
  ...["complete", "cancel", "reopen"].map((name) => ({
    method: "POST" as const,
    url: `/v1/follow-ups/:followUpId/${name}`,
    path: { followUpId: MISSING },
    payload: { expectedVersion: 1 },
    expect: receptionAndDoctor(404),
  })),
  {
    method: "POST",
    url: "/v1/follow-ups/:followUpId/calls",
    path: { followUpId: MISSING },
    payload: { id: MISSING, outcome: "reached" },
    expect: receptionOnly(404),
  },
  // P7 documents. Commands address a document that does not exist.
  {
    method: "GET",
    url: "/v1/patients/:patientId/documents",
    path: { patientId: MISSING },
    expect: receptionAndDoctor(404),
  },
  {
    method: "GET",
    url: "/v1/documents/:documentId",
    path: { documentId: MISSING },
    expect: receptionAndDoctor(404),
  },
  {
    method: "GET",
    url: "/v1/documents/:documentId/url",
    path: { documentId: MISSING },
    expect: receptionAndDoctor(404),
  },
  {
    method: "POST",
    url: "/v1/documents/upload-url",
    payload: {},
    expect: receptionAndDoctor(400),
  },
  { method: "POST", url: "/v1/documents", payload: {}, expect: receptionAndDoctor(400) },
  {
    method: "PATCH",
    url: "/v1/documents/:documentId",
    path: { documentId: MISSING },
    payload: { expectedVersion: 1, type: "other" },
    expect: receptionAndDoctor(404),
  },
  ...Object.entries({
    files: { fileId: MISSING },
    "mark-error": { reason: "Wrong patient" },
    restore: {},
  }).map(([name, body]) => ({
    method: "POST" as const,
    url: `/v1/documents/:documentId/${name}`,
    path: { documentId: MISSING },
    payload: { expectedVersion: 1, ...body },
    expect: receptionAndDoctor(404),
  })),
  // P6 appointments. Commands address an appointment that does not exist.
  { method: "GET", url: "/v1/appointments", expect: receptionOnly(200) },
  { method: "GET", url: "/v1/appointments/attention", expect: receptionOnly(200) },
  { method: "GET", url: "/v1/appointments/mine", expect: doctorOnly(200) },
  { method: "POST", url: "/v1/appointments", payload: {}, expect: receptionOnly(400) },
  // Without `date`: 400 is past the role check.
  {
    method: "GET",
    url: "/v1/doctors/:doctorId/slots",
    path: { doctorId: MISSING },
    expect: receptionOnly(400),
  },
  {
    method: "PATCH",
    url: "/v1/appointments/:appointmentId",
    path: { appointmentId: MISSING },
    payload: { expectedVersion: 1, reason: null },
    expect: receptionOnly(404),
  },
  ...(
    [
      ["arrive", { visitId: MISSING }],
      ["cancel", {}],
      ["no-show", {}],
      ["keep", {}],
      ["correct", { to: "scheduled" }],
    ] as const
  ).map(([name, body]) => ({
    method: "POST" as const,
    url: `/v1/appointments/:appointmentId/${name}`,
    path: { appointmentId: MISSING },
    payload: { expectedVersion: 1, ...body },
    expect: receptionOnly(404),
  })),
  {
    method: "GET",
    url: "/v1/doctors/:doctorId/date-exceptions",
    path: { doctorId: MISSING },
    expect: everyone(404),
  },
  {
    method: "POST",
    url: "/v1/doctors/:doctorId/date-exceptions",
    path: { doctorId: MISSING },
    payload: { id: MISSING, date: "2099-01-01", kind: "unavailable" },
    expect: ownerOnly(404),
  },
  {
    method: "POST",
    url: "/v1/doctors/:doctorId/date-exceptions/:exceptionId/cancel",
    path: { doctorId: MISSING, exceptionId: MISSING },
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
let inactive: FixtureClinic<Who>;
let suspended: FixtureClinic<Who>;

beforeAll(async () => {
  const users = {
    receptionist: { roles: ["receptionist" as const] },
    doctor: { roles: ["doctor" as const] },
    owner: { roles: ["owner" as const] },
    ownerDoctor: { roles: ["owner" as const, "doctor" as const] },
  };
  [clinic, inactive, suspended] = await Promise.all([
    suite.fx.seedClinic({ users }),
    suite.fx.seedClinic({ users, subscription: "inactive" }),
    suite.fx.seedClinic({ users, suspended: true }),
  ]);
});

/**
 * One client address per (clinic, role): the matrix sends hundreds of requests, and the global
 * rate limit (300 a minute) is per address.
 */
const clients = new Map<string, string>();
const addressOf = (c: FixtureClinic<Who>, who: Who): string => {
  const key = `${c.id}:${who}`;
  if (!clients.has(key)) {
    clients.set(key, `10.${Math.floor(clients.size / 250)}.${clients.size % 250}.1`);
  }
  return clients.get(key) as string;
};

const send = (c: FixtureClinic<Who>, row: Row, who: Who) =>
  suite.app.inject({
    remoteAddress: addressOf(c, who),
    method: row.method,
    url: row.url.replace(/:(\w+)/g, (_m, name: string) => row.path?.[name] ?? ""),
    headers: { authorization: `Bearer ${c.users[who].token}` },
    ...(row.payload ? { payload: row.payload } : {}),
  });

/** The access a route declared, as the app registered it. */
type DeclaredAccess = { allowInactiveClinic?: boolean; allowInactiveFor?: readonly string[] };
const accessOf = (row: Row): DeclaredAccess => {
  const route = suite.routes.find((r) => r.url === row.url && r.methods.includes(row.method));
  return (route?.access ?? {}) as DeclaredAccess;
};

/**
 * What a row answers in a clinic that is not active yet. Own-account routes ignore the clinic's
 * state; setup routes admit the owner (and the route's own role check still applies); every other
 * route, and every other role, is stopped with `clinic_inactive` before the role is looked at.
 */
const whileInactive = (row: Row, who: Who): Expect => {
  const access = accessOf(row);
  if (access.allowInactiveClinic) {
    return row.expect[who];
  }
  const isOwner = who === "owner" || who === "ownerDoctor";
  return access.allowInactiveFor?.includes("owner") && isOwner
    ? row.expect[who]
    : "clinic_inactive";
};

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
    const res = await send(clinic, row, who);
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

describe("role matrix while the clinic is not active", () => {
  const P2_PREFIXES = ["/v1/clinic", "/v1/doctors", "/v1/receptionists"];

  it("every P2 route is a setup route open to the owner while the clinic is inactive", () => {
    const isSetup = (url: string) =>
      P2_PREFIXES.some((p) => url === p || url.startsWith(`${p}/`)) &&
      // P4 and P6: the queue and booking, not setup.
      !["/v1/doctors/:doctorId/availability", "/v1/doctors/:doctorId/slots"].includes(url);
    const rows = MATRIX.filter((r) => isSetup(r.url));
    expect(rows.length).toBeGreaterThan(15);
    for (const row of rows) {
      expect({ row: `${row.method} ${row.url}`, for: accessOf(row).allowInactiveFor }).toEqual({
        row: `${row.method} ${row.url}`,
        for: ["owner"],
      });
    }
  });

  const cases = MATRIX.flatMap((row) =>
    WHO.map((who) => ({ row, who, label: `${row.method} ${row.url} as ${who}` })),
  );

  it.each(cases)("inactive: $label", async ({ row, who }) => {
    const want = whileInactive(row, who);
    const res = await send(inactive, row, who);
    if (want === "clinic_inactive" || want === "forbidden") {
      expect(res.statusCode).toBe(403);
      expect(Problem.parse(res.json()).code).toBe(want);
    } else {
      expect(res.statusCode).toBe(want);
    }
  });

  it.each(cases)("suspended: $label", async ({ row, who }) => {
    const res = await send(suspended, row, who);
    if (accessOf(row).allowInactiveClinic) {
      expect(res.statusCode).toBe(row.expect[who] === "forbidden" ? 403 : row.expect[who]);
    } else {
      expect([res.statusCode, Problem.parse(res.json()).code]).toEqual([403, "clinic_inactive"]);
    }
  });
});
