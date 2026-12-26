import { newId, Problem } from "@oneswasth/shared";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "../../src/db/client";
import { clinicMemberships } from "../../src/db/schema";
import { withClinicTx } from "../../src/db/with-clinic-tx";
import { anyRole } from "../../src/plugins/auth";
import type { FixtureClinic } from "./helpers/fixtures";
import { useApiSuite } from "./helpers/suite";
import { coverageProblems, hasParams } from "./helpers/tenant-harness";
import type { CollectedRoute } from "./helpers/test-app";

type Users = "owner" | "other" | "reception";
type Clinic = FixtureClinic<Users>;

/**
 * ADR §11 harness, extended by every phase that adds a route with an ID in its path. Every entry
 * runs against the real route (no test-only routes).
 * Key: `METHOD /v1/path/:param`. The function returns what to send for clinic B's data, so
 * the call is made with clinic A's token. Expected answer: 404 `not_found`, never 403.
 */
const CROSS_TENANT_FIXTURES: Record<
  string,
  (b: Clinic) => {
    params: Record<string, string>;
    query?: string;
    body?: object;
    /** Whose token of clinic A to use: a role the route admits. The owner unless stated. */
    as?: Users;
  }
> = {
  "POST /v1/clinic/date-exceptions/:exceptionId/cancel": () => ({
    params: { exceptionId: exceptionOfB },
  }),
  "GET /v1/doctors/:doctorId": (b) => ({ params: { doctorId: doctorOf(b) } }),
  "PATCH /v1/doctors/:doctorId": (b) => ({
    params: { doctorId: doctorOf(b) },
    body: { expectedVersion: 1, room: "Hijacked" },
  }),
  "PATCH /v1/doctors/:doctorId/schedule": (b) => ({
    params: { doctorId: doctorOf(b) },
    body: { expectedVersion: 1, blocks: [] },
  }),
  "GET /v1/doctors/:doctorId/deactivation-impact": (b) => ({
    params: { doctorId: doctorOf(b) },
  }),
  "POST /v1/doctors/:doctorId/deactivate": (b) => ({ params: { doctorId: doctorOf(b) } }),
  "POST /v1/doctors/:doctorId/reactivate": (b) => ({ params: { doctorId: doctorOf(b) } }),
  "POST /v1/receptionists/:receptionistId/deactivate": (b) => ({
    params: { receptionistId: b.users.reception.membershipIds[0] ?? "" },
  }),
  "POST /v1/receptionists/:receptionistId/reactivate": (b) => ({
    params: { receptionistId: b.users.reception.membershipIds[0] ?? "" },
  }),
  "GET /v1/patients/:patientId": () => ({ as: "reception", params: { patientId: patientOfB } }),
  "PATCH /v1/patients/:patientId": () => ({
    as: "reception",
    params: { patientId: patientOfB },
    body: { expectedVersion: 1, fullName: "Hijacked" },
  }),
  "POST /v1/patients/:patientId/corrections": () => ({
    as: "other",
    params: { patientId: patientOfB },
    body: { id: newId(), note: "Hijacked" },
  }),
  "POST /v1/patient-corrections/:correctionId/apply": () => ({
    as: "reception",
    params: { correctionId: correctionOfB },
  }),
  "POST /v1/patient-corrections/:correctionId/dismiss": () => ({
    as: "reception",
    params: { correctionId: correctionOfB },
  }),
  "GET /v1/visits/:visitId": () => ({ as: "reception", params: { visitId: visitOfB } }),
  "POST /v1/visits/:visitId/notes": () => ({
    as: "other",
    params: { visitId: visitOfB },
    body: { id: newId(), body: "Hijacked" },
  }),
  "GET /v1/patients/:patientId/visits": () => ({ as: "other", params: { patientId: patientOfB } }),
  "POST /v1/doctors/:doctorId/availability": (b) => ({
    as: "reception",
    params: { doctorId: doctorOf(b) },
    body: { status: "absent", expectedStatus: "available" },
  }),
  "GET /v1/doctors/:doctorId/slots": (b) => ({
    as: "reception",
    params: { doctorId: doctorOf(b) },
    query: `?date=${new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)}`,
  }),
  "GET /v1/doctors/:doctorId/date-exceptions": (b) => ({ params: { doctorId: doctorOf(b) } }),
  "POST /v1/doctors/:doctorId/date-exceptions": (b) => ({
    params: { doctorId: doctorOf(b) },
    body: { id: newId(), date: "2099-01-01", kind: "unavailable" },
  }),
  // Clinic A's own doctor with B's leave: the id must not be found through another doctor either.
  "POST /v1/doctors/:doctorId/date-exceptions/:exceptionId/cancel": () => ({
    params: { doctorId: doctorOf(a), exceptionId: leaveOfB },
  }),
  "PATCH /v1/appointments/:appointmentId": () => ({
    as: "reception",
    params: { appointmentId: appointmentOfB },
    body: { expectedVersion: 1, reason: "Hijacked" },
  }),
  "GET /v1/patients/:patientId/documents": () => ({
    as: "reception",
    params: { patientId: patientOfB },
  }),
  "GET /v1/documents/:documentId": () => ({ as: "other", params: { documentId: documentOfB } }),
  "GET /v1/documents/:documentId/url": () => ({
    as: "reception",
    params: { documentId: documentOfB },
  }),
  "PATCH /v1/documents/:documentId": () => ({
    as: "other",
    params: { documentId: documentOfB },
    body: { expectedVersion: 1, title: "Hijacked" },
  }),
  ...Object.fromEntries(
    Object.entries({
      files: () => ({ fileId: newId() }),
      "mark-error": () => ({ reason: "Hijacked" }),
      restore: () => ({}),
    }).map(([name, body]) => [
      `POST /v1/documents/:documentId/${name}`,
      () => ({
        as: "reception" as const,
        params: { documentId: documentOfB },
        body: { expectedVersion: 1, ...body() },
      }),
    ]),
  ),
  "GET /v1/follow-ups/:followUpId": () => ({
    as: "reception",
    params: { followUpId: followUpOfB },
  }),
  "GET /v1/patients/:patientId/follow-ups": () => ({
    as: "other",
    params: { patientId: patientOfB },
  }),
  "PATCH /v1/follow-ups/:followUpId": () => ({
    as: "other",
    params: { followUpId: followUpOfB },
    body: { expectedVersion: 1, instructions: "Hijacked" },
  }),
  "POST /v1/follow-ups/:followUpId/calls": () => ({
    as: "reception",
    params: { followUpId: followUpOfB },
    body: { id: newId(), outcome: "reached" },
  }),
  ...Object.fromEntries(
    ["complete", "cancel", "reopen"].map((name) => [
      `POST /v1/follow-ups/:followUpId/${name}`,
      () => ({
        as: "reception" as const,
        params: { followUpId: followUpOfB },
        body: { expectedVersion: 1 },
      }),
    ]),
  ),
  ...Object.fromEntries(
    Object.entries({
      arrive: () => ({ visitId: newId() }),
      cancel: () => ({}),
      "no-show": () => ({}),
      keep: () => ({}),
      correct: () => ({ to: "scheduled" }),
    }).map(([name, body]) => [
      `POST /v1/appointments/:appointmentId/${name}`,
      () => ({
        as: "reception" as const,
        params: { appointmentId: appointmentOfB },
        body: { expectedVersion: 1, ...body() },
      }),
    ]),
  ),
  ...Object.fromEntries(
    Object.entries({
      "add-to-queue": () => ({ doctorId: doctorOf(a) }),
      move: () => ({ direction: "up", swapWithVisitId: visitOfB }),
      reassign: () => ({ doctorId: doctorOf(a) }),
      "start-consulting": () => ({ expectedConsultingVisitId: null }),
      complete: () => ({}),
      cancel: () => ({}),
      correct: () => ({ to: "waiting" }),
    }).map(([name, body]) => [
      `POST /v1/visits/:visitId/${name}`,
      () => ({
        as: "reception" as const,
        params: { visitId: visitOfB },
        body: { expectedVersion: 1, ...body() },
      }),
    ]),
  ),
};

/** The doctor id (= the doctor membership id) of a fixture clinic's doctor user. */
const doctorOf = (c: Clinic): string => c.users.other.membershipIds[0] ?? "";

/** Clinic B's date exception, seeded in `beforeAll`. */
let exceptionOfB = "";
/** Clinic B's patient and its open correction suggestion, seeded in `beforeAll`. */
let patientOfB = "";
let correctionOfB = "";
/** Clinic B's arrived patient's visit, seeded in `beforeAll`. */
let visitOfB = "";
/** Clinic B's booked appointment and its doctor's day of leave, seeded in `beforeAll`. */
let appointmentOfB = "";
let leaveOfB = "";
/** Clinic B's follow-up, seeded in `beforeAll`. */
let followUpOfB = "";
/** Clinic B's document and its file, seeded in `beforeAll`. */
let documentOfB = "";
let fileOfB = "";

/** Routes with a path parameter that do not address a clinic-owned resource. */
const NO_TENANT_RESOURCE: Record<string, string> = {};

let a: Clinic;
let b: Clinic;

const suite = useApiSuite();

const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

const problemOf = (res: { json(): unknown }) => Problem.parse(res.json());

beforeAll(async () => {
  const users = {
    owner: { roles: ["owner" as const] },
    other: { roles: ["doctor" as const] },
    reception: { roles: ["receptionist" as const] },
  };
  [a, b] = await Promise.all([suite.fx.seedClinic({ users }), suite.fx.seedClinic({ users })]);
  exceptionOfB = newId();
  await suite.fx
    .admin`insert into app.clinic_date_exceptions (id, clinic_id, date, kind, created_by)
    values (${exceptionOfB}, ${b.id}, '2099-01-01', 'closed', ${b.users.owner.id})`;
  patientOfB = newId();
  correctionOfB = newId();
  await suite.fx.admin`
    insert into app.patients (id, clinic_id, patient_number, full_name, name_search, mobile_e164, created_by)
    values (${patientOfB}, ${b.id}, 1001, 'Bina Shah', 'bina shah', '+919811111111', ${b.users.reception.id})`;
  await suite.fx.admin`
    insert into app.patient_correction_suggestions (id, clinic_id, patient_id, note, suggested_by)
    values (${correctionOfB}, ${b.id}, ${patientOfB}, 'Wrong age', ${b.users.other.id})`;
  visitOfB = newId();
  await suite.fx.admin`
    insert into app.visits (id, clinic_id, visit_number, patient_id, visit_type, status, clinic_date, registered_at, created_by)
    values (${visitOfB}, ${b.id}, 1001, ${patientOfB}, 'walk_in', 'registered',
      (now() at time zone 'Asia/Kolkata')::date, now(), ${b.users.reception.id})`;
  appointmentOfB = newId();
  leaveOfB = newId();
  await suite.fx.admin`
    insert into app.appointments (id, clinic_id, patient_id, doctor_id, starts_at, slot_minutes, clinic_date, created_by)
    select ${appointmentOfB}, ${b.id}, ${patientOfB}, ${doctorOf(b)}, now(), 10,
      (now() at time zone 'Asia/Kolkata')::date, ${b.users.reception.id}`;
  await suite.fx.admin`
    insert into app.doctor_date_exceptions (id, clinic_id, doctor_id, date, kind, created_by)
    values (${leaveOfB}, ${b.id}, ${doctorOf(b)}, '2099-01-01', 'unavailable', ${b.users.owner.id})`;
  documentOfB = newId();
  fileOfB = newId();
  await suite.fx.admin`
    insert into app.documents (id, clinic_id, patient_id, type, sort_date, created_by)
    values (${documentOfB}, ${b.id}, ${patientOfB}, 'prescription', '2026-12-25',
            ${b.users.reception.id})`;
  await suite.fx.admin`
    insert into app.document_files
      (id, clinic_id, document_id, version_number, storage_path, mime_type, size_bytes, uploaded_by)
    values (${fileOfB}, ${b.id}, ${documentOfB}, 1, ${`clinic/${b.id}/x/${fileOfB}`}, 'image/jpeg',
            12, ${b.users.reception.id})`;
  followUpOfB = newId();
  await suite.fx.admin`
    insert into app.follow_ups (id, clinic_id, patient_id, due_date, reminder_channel, created_by)
    values (${followUpOfB}, ${b.id}, ${patientOfB}, '2026-12-25', 'phone', ${b.users.reception.id})`;
});

const get = (url: string, token: string, headers: Record<string, string> = {}) =>
  suite.app.inject({
    method: "GET",
    url,
    headers: { authorization: `Bearer ${token}`, ...headers },
  });

describe("coverage rule", () => {
  it("every route with a path parameter has a fixture or a reasoned exemption", () => {
    expect(coverageProblems(suite.routes, CROSS_TENANT_FIXTURES, NO_TENANT_RESOURCE)).toEqual([]);
  });

  it("fails for a new route that has neither (the rule has teeth)", () => {
    const withNew: CollectedRoute[] = [
      ...suite.routes,
      { methods: ["GET"], url: "/v1/not-covered/:id", access: anyRole },
    ];
    expect(coverageProblems(withNew, CROSS_TENANT_FIXTURES, NO_TENANT_RESOURCE)).toEqual([
      "GET /v1/not-covered/:id has no cross-tenant fixture and no NO_TENANT_RESOURCE entry",
    ]);
  });

  it("fails for stale or unexplained entries", () => {
    expect(
      coverageProblems(suite.routes, { "GET /v1/gone/:id": () => ({ params: {} }) }, {}),
    ).toEqual(
      expect.arrayContaining([
        "GET /v1/gone/:id is listed but is not a parameterised route",
        "GET /v1/doctors/:doctorId has no cross-tenant fixture and no NO_TENANT_RESOURCE entry",
      ]),
    );
    expect(coverageProblems(suite.routes, CROSS_TENANT_FIXTURES, { "GET /v1/x/:id": " " })).toEqual(
      expect.arrayContaining(["GET /v1/x/:id is exempt without a reason"]),
    );
  });
});

describe("another clinic's IDs", () => {
  const entries = Object.entries(CROSS_TENANT_FIXTURES);

  it.each(entries)("%s -> 404 not_found with clinic A's token and B's IDs", async (key, make) => {
    const [method, template] = key.split(" ") as [string, string];
    expect(hasParams(template)).toBe(true);
    const { params, query = "", body, as = "owner" } = make(b);
    const url = template.replace(/:(\w+)/g, (_m, name: string) => params[name] ?? "") + query;
    const res = await suite.app.inject({
      method: method as "GET",
      url,
      headers: { authorization: `Bearer ${a.users[as].token}` },
      ...(body ? { payload: body } : {}),
    });
    expect(res.statusCode).toBe(404);
    expect(problemOf(res).code).toBe("not_found");
  });

  it("the same call with the owner's own clinic ID succeeds (the 404 is about tenancy)", async () => {
    const own = doctorOf(a);
    expect((await get(`/v1/doctors/${own}`, a.users.owner.token)).statusCode).toBe(200);
  });

  it("none of those calls changed clinic B's doctor or receptionist", async () => {
    const rows = await suite.fx.admin`
      select role, status from app.clinic_memberships
      where clinic_id = ${b.id} and role in ('doctor', 'receptionist')`;
    expect(rows.map((r) => r.status)).toEqual(["active", "active"]);
    const [profile] = await suite.fx
      .admin`select room, version from app.doctor_profiles where clinic_id = ${b.id}`;
    expect(profile).toMatchObject({ room: null, version: 1 });
  });

  it("clinic B's date exception is untouched by A's attempt, and A can cancel its own", async () => {
    const [still] = await suite.fx.admin`
      select cancelled_at from app.clinic_date_exceptions where id = ${exceptionOfB}`;
    expect(still?.cancelled_at).toBeNull();

    const id = newId();
    const created = await suite.app.inject({
      method: "POST",
      url: "/v1/clinic/date-exceptions",
      headers: { authorization: `Bearer ${a.users.owner.token}` },
      payload: { id, date: "2099-02-02", kind: "closed" },
    });
    expect(created.statusCode).toBe(201);
    const own = await suite.app.inject({
      method: "POST",
      url: `/v1/clinic/date-exceptions/${id}/cancel`,
      headers: { authorization: `Bearer ${a.users.owner.token}` },
    });
    expect(own.statusCode).toBe(200);
  });

  it("clinic B's patient and correction are untouched, and never appear in A's lists", async () => {
    const [patient] = await suite.fx
      .admin`select full_name, version from app.patients where id = ${patientOfB}`;
    expect(patient).toEqual({ full_name: "Bina Shah", version: 1 });
    const corrections = await suite.fx
      .admin`select id, status from app.patient_correction_suggestions where clinic_id = ${b.id}`;
    expect(corrections).toEqual([{ id: correctionOfB, status: "open" }]);

    const token = a.users.reception.token;
    const post = (url: string, payload: object) =>
      suite.app.inject({
        method: "POST",
        url,
        headers: { authorization: `Bearer ${token}` },
        payload,
      });
    expect((await post("/v1/patients/search", { query: "bina" })).json().items).toEqual([]);
    const probe = { fullName: "Bina Shah", mobileE164: "+919811111111" };
    expect((await post("/v1/patients/find-duplicates", probe)).json().items).toEqual([]);
    expect((await get("/v1/patients/count", token)).json()).toEqual({ count: 0 });
    expect((await get("/v1/patient-corrections", token)).json().items).toEqual([]);

    // An id already used in clinic B cannot be created in A, and says nothing about B.
    const taken = await post("/v1/patients", { id: patientOfB, fullName: "Someone Else" });
    expect([taken.statusCode, problemOf(taken).code]).toEqual([400, "validation_failed"]);
  });

  it("clinic B's visit is untouched, and its ids are refused inside a body too", async () => {
    const token = a.users.reception.token;
    const post = (url: string, payload: object) =>
      suite.app.inject({
        method: "POST",
        url,
        headers: { authorization: `Bearer ${token}` },
        payload,
      });
    const patientOfA = newId();
    await post("/v1/patients", { id: patientOfA, fullName: "Asha Rao" });
    const visit = { patientId: patientOfA, doctorId: doctorOf(a), addToQueue: true };
    for (const foreign of [{ patientId: patientOfB }, { doctorId: doctorOf(b) }]) {
      const res = await post("/v1/visits", { id: newId(), ...visit, ...foreign });
      expect([res.statusCode, problemOf(res).code]).toEqual([404, "not_found"]);
    }
    const own = await post("/v1/visits", { id: newId(), ...visit });
    expect(own.statusCode).toBe(201);
    const reassign = await post(`/v1/visits/${own.json().id}/reassign`, {
      expectedVersion: 1,
      doctorId: doctorOf(b),
    });
    expect([reassign.statusCode, problemOf(reassign).code]).toEqual([404, "not_found"]);
    const taken = await post("/v1/visits", { id: visitOfB, ...visit });
    expect([taken.statusCode, problemOf(taken).code]).not.toContain(200);

    const [row] = await suite.fx
      .admin`select status, version from app.visits where id = ${visitOfB}`;
    expect(row).toEqual({ status: "registered", version: 1 });
    expect((await get("/v1/queues/today", token)).body).not.toContain(visitOfB);
  });

  it("clinic B's appointment and leave are untouched, and its ids are refused in bodies", async () => {
    const token = a.users.reception.token;
    const post = (url: string, payload: object) =>
      suite.app.inject({
        method: "POST",
        url,
        headers: { authorization: `Bearer ${token}` },
        payload,
      });
    const patientOfA = newId();
    await post("/v1/patients", { id: patientOfA, fullName: "Meera Joshi" });
    const booking = {
      patientId: patientOfA,
      doctorId: doctorOf(a),
      startsAt: "2099-01-01T05:00:00.000Z",
    };
    for (const foreign of [{ patientId: patientOfB }, { doctorId: doctorOf(b) }]) {
      const res = await post("/v1/appointments", { id: newId(), ...booking, ...foreign });
      expect([res.statusCode, problemOf(res).code]).toEqual([404, "not_found"]);
    }
    const visit = await post("/v1/visits", {
      id: newId(),
      patientId: patientOfA,
      addToQueue: false,
      appointment: { id: appointmentOfB, expectedVersion: 1 },
    });
    expect([visit.statusCode, problemOf(visit).code]).toEqual([404, "not_found"]);

    const [appointment] = await suite.fx
      .admin`select status, reason, version from app.appointments where id = ${appointmentOfB}`;
    expect(appointment).toEqual({ status: "scheduled", reason: null, version: 1 });
    const [leave] = await suite.fx
      .admin`select cancelled_at from app.doctor_date_exceptions where id = ${leaveOfB}`;
    expect(leave?.cancelled_at).toBeNull();
    for (const url of ["/v1/appointments", "/v1/appointments/attention", "/v1/queues/today"]) {
      expect((await get(url, token)).body).not.toContain(appointmentOfB);
    }
  });

  it("clinic B's follow-up is untouched, and its ids are refused in bodies", async () => {
    const token = a.users.reception.token;
    const post = (url: string, payload: object) =>
      suite.app.inject({
        method: "POST",
        url,
        headers: { authorization: `Bearer ${token}` },
        payload,
      });
    const patientOfA = newId();
    await post("/v1/patients", { id: patientOfA, fullName: "Kiran Desai" });
    const followUp = { patientId: patientOfA, dueDate: tomorrow(), reminderChannel: "none" };
    for (const foreign of [
      { patientId: patientOfB },
      { sourceVisitId: visitOfB },
      { assignedDoctorId: doctorOf(b) },
    ]) {
      const res = await post("/v1/follow-ups", { id: newId(), ...followUp, ...foreign });
      expect([res.statusCode, problemOf(res).code]).toEqual([404, "not_found"]);
    }
    const visit = await post("/v1/visits", {
      id: newId(),
      patientId: patientOfA,
      addToQueue: false,
      followUps: [{ id: followUpOfB, expectedVersion: 1 }],
    });
    expect([visit.statusCode, problemOf(visit).code]).toEqual([404, "not_found"]);
    const taken = await post("/v1/follow-ups", { id: followUpOfB, ...followUp });
    expect([taken.statusCode, problemOf(taken).code]).toEqual([400, "validation_failed"]);

    const [row] = await suite.fx
      .admin`select status, instructions, version from app.follow_ups where id = ${followUpOfB}`;
    expect(row).toEqual({ status: "active", instructions: null, version: 1 });
    for (const url of ["/v1/follow-ups", `/v1/follow-ups?doctorId=${doctorOf(b)}`]) {
      expect((await get(url, token)).body).not.toContain(followUpOfB);
    }
    expect((await get("/v1/follow-ups/count", token)).json()).toEqual({ due: 0 });
  });

  it("clinic B's document is untouched, and its ids are refused in bodies", async () => {
    const post = (url: string, payload: object) =>
      suite.app.inject({
        method: "POST",
        url,
        headers: { authorization: `Bearer ${a.users.reception.token}` },
        payload,
      });
    const patientOfA = newId();
    await post("/v1/patients", { id: patientOfA, fullName: "Farah Khan" });
    const upload = { documentId: newId(), fileId: newId(), mimeType: "image/jpeg", sizeBytes: 12 };
    const create = { id: newId(), fileId: newId(), type: "other" };
    for (const [url, payload] of [
      ["/v1/documents/upload-url", { ...upload, patientId: patientOfB }],
      ["/v1/documents", { ...create, patientId: patientOfB }],
      ["/v1/documents", { ...create, patientId: patientOfA, visitId: visitOfB }],
    ] as const) {
      const res = await post(url, payload);
      expect([res.statusCode, problemOf(res).code]).toEqual([404, "not_found"]);
    }
    // B's ids with A's patient lead to a path in A's own folder, where there is nothing.
    const taken = await post("/v1/documents", {
      ...create,
      id: documentOfB,
      fileId: fileOfB,
      patientId: patientOfA,
    });
    expect([taken.statusCode, problemOf(taken).code]).toEqual([409, "upload_missing"]);
    const [row] = await suite.fx
      .admin`select title, error_at, version from app.documents where id = ${documentOfB}`;
    expect(row).toEqual({ title: null, error_at: null, version: 1 });
  });

  it("a foreign ID looks the same as an ID that does not exist", async () => {
    const foreign = await get(`/v1/doctors/${doctorOf(b)}`, a.users.owner.token);
    const missing = await get(
      "/v1/doctors/019f0000-0000-7000-8000-000000000000",
      a.users.owner.token,
    );
    const strip = (r: { json(): Record<string, unknown> }) => {
      const { requestId: _r, ...rest } = r.json();
      return rest;
    };
    expect(foreign.statusCode).toBe(missing.statusCode);
    expect(strip(foreign)).toEqual(strip(missing));
  });
});

describe("the client cannot choose the clinic", () => {
  const FOREIGN_KEYS = ["clinicId", "clinic_id"];

  it("GET /v1/me ignores a clinic in the query string and in headers", async () => {
    const query = FOREIGN_KEYS.map((k) => `${k}=${b.id}`).join("&");
    const res = await get(`/v1/me?${query}`, a.users.owner.token, {
      "x-clinic-id": b.id,
      "x-clinic-code": b.code,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().clinic.id).toBe(a.id);
  });

  it("PATCH /v1/me with a clinic in the body is rejected, and nothing changes anywhere", async () => {
    for (const key of FOREIGN_KEYS) {
      const res = await suite.app.inject({
        method: "PATCH",
        url: "/v1/me",
        headers: { authorization: `Bearer ${a.users.other.token}` },
        payload: { preferredLanguage: "hi", [key]: b.id },
      });
      expect(res.statusCode).toBe(400);
      expect(problemOf(res).code).toBe("validation_failed");
    }
    const [user] = await suite.fx.admin`
      select preferred_language from app.users where id = ${a.users.other.id}`;
    expect(user?.preferred_language).toBe("en");
  });

  it("PATCH /v1/me with a clinic in query and headers changes only the caller, and audits under A", async () => {
    const res = await suite.app.inject({
      method: "PATCH",
      url: `/v1/me?clinicId=${b.id}&clinic_id=${b.id}`,
      headers: { authorization: `Bearer ${a.users.owner.token}`, "x-clinic-id": b.id },
      payload: { preferredLanguage: "hi" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().clinic.id).toBe(a.id);

    const audits = await suite.fx.admin`
      select clinic_id from app.audit_events where entity_id = ${a.users.owner.id} and action = 'user.updated'`;
    expect(audits.map((r) => r.clinic_id)).toEqual([a.id]);
    const [bOwner] = await suite.fx.admin`
      select preferred_language from app.users where id = ${b.users.owner.id}`;
    expect(bOwner?.preferred_language).toBe("en");
    const bAudits = await suite.fx.admin`
      select 1 from app.audit_events where clinic_id = ${b.id} and action = 'user.updated'`;
    expect(bAudits).toHaveLength(0);
  });
});

describe("RLS backstop", () => {
  const ctxFor = (c: Clinic, u: Users) => ({
    clinicId: c.id,
    userId: c.users[u].id,
    roles: c.users[u].roles,
    actorKind: "user" as const,
  });

  it("a query with the clinic filter deliberately left out still sees only the caller's clinic", async () => {
    const seen = await withClinicTx(ctxFor(a, "owner"), (tx) =>
      tx.select({ clinicId: clinicMemberships.clinicId }).from(clinicMemberships),
    );
    expect(seen.length).toBeGreaterThan(0);
    expect(new Set(seen.map((r) => r.clinicId))).toEqual(new Set([a.id]));

    const seenB = await withClinicTx(ctxFor(b, "owner"), (tx) =>
      tx.select({ clinicId: clinicMemberships.clinicId }).from(clinicMemberships),
    );
    expect(new Set(seenB.map((r) => r.clinicId))).toEqual(new Set([b.id]));
  });

  it("looking up another clinic's row by ID without a filter finds nothing", async () => {
    const found = await withClinicTx(ctxFor(a, "owner"), (tx) =>
      tx
        .select({ id: clinicMemberships.id })
        .from(clinicMemberships)
        .where(eq(clinicMemberships.id, b.users.owner.membershipIds[0] as string)),
    );
    expect(found).toEqual([]);
  });

  it("outside withClinicTx there is no clinic context, so no rows at all", async () => {
    const rows = await getDb().select({ id: clinicMemberships.id }).from(clinicMemberships);
    expect(rows).toEqual([]);
  });
});
