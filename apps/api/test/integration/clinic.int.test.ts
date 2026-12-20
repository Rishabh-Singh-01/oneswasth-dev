import { newId, Problem } from "@oneswasth/shared";
import { beforeAll, describe, expect, it } from "vitest";
import type { FixtureClinic } from "./helpers/fixtures";
import { useApiSuite } from "./helpers/suite";

type Who = "owner" | "receptionist" | "doctor";
/** Any fixture clinic, whatever users it was seeded with. */
type Clinic = { id: string; users: Record<string, { token: string; id: string }> };
const suite = useApiSuite();
let active: FixtureClinic<Who>;
let setup: FixtureClinic<Who>; // inactive, as a clinic is while the owner sets it up

beforeAll(async () => {
  const users = {
    owner: { roles: ["owner" as const] },
    receptionist: { roles: ["receptionist" as const] },
    doctor: { roles: ["doctor" as const] },
  };
  [active, setup] = await Promise.all([
    suite.fx.seedClinic({ users }),
    suite.fx.seedClinic({ users, subscription: "inactive" }),
  ]);
});

const call = (
  c: Clinic,
  who: string,
  method: "GET" | "PATCH" | "POST",
  url: string,
  payload?: object,
) =>
  suite.app.inject({
    method,
    url,
    headers: { authorization: `Bearer ${c.users[who]?.token}` },
    ...(payload ? { payload } : {}),
  });
const owner = (c: Clinic, method: "GET" | "PATCH" | "POST", url: string, payload?: object) =>
  call(c, "owner", method, url, payload);
const problem = (res: { json(): unknown }) => Problem.parse(res.json());
const audits = (c: Clinic, action: string) =>
  suite.fx
    .admin`select * from app.audit_events where clinic_id = ${c.id} and action = ${action} order by at`;
const daysAhead = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const week = (...days: number[]) =>
  days.map((weekday) => ({ weekday, opensAt: "09:00", closesAt: "17:00" }));

describe("GET /v1/clinic", () => {
  it.each(["owner", "receptionist", "doctor"] as const)(
    "%s can read the profile and settings",
    async (who) => {
      const res = await call(active, who, "GET", "/v1/clinic");
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({
        id: active.id,
        code: active.code,
        timezone: "Asia/Kolkata",
        setupStatus: "active",
        version: expect.any(Number),
        settings: { defaultReminderChannel: "whatsapp", version: 1 },
      });
    },
  );

  it("omits what is not set instead of sending empty strings", async () => {
    const body = (await owner(active, "GET", "/v1/clinic")).json();
    for (const key of ["address", "city", "primaryPhoneE164", "email"]) {
      expect(body).not.toHaveProperty(key);
    }
  });
});

describe("PATCH /v1/clinic", () => {
  it("updates the profile while the clinic is inactive, bumps the version and audits the changed fields", async () => {
    const res = await owner(setup, "PATCH", "/v1/clinic", {
      expectedVersion: 1,
      name: "  Care Clinic ",
      address: "12 MG Road",
      city: "Pune",
      primaryPhoneE164: "+912012345678",
      email: "care@example.com",
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      name: "Care Clinic",
      address: "12 MG Road",
      city: "Pune",
      primaryPhoneE164: "+912012345678",
      version: 2,
    });
    const [event] = await audits(setup, "clinic.profile_updated");
    expect(event).toMatchObject({ actor_kind: "user", actor_user_id: setup.users.owner.id });
    expect(Object.keys(event?.after as object).sort()).toEqual(
      ["address", "city", "email", "name", "primaryPhoneE164"].sort(),
    );
  });

  it("clears a field with null and leaves omitted fields alone", async () => {
    const res = await owner(setup, "PATCH", "/v1/clinic", { expectedVersion: 2, email: null });
    expect(res.statusCode).toBe(200);
    expect(res.json()).not.toHaveProperty("email");
    expect(res.json()).toMatchObject({ city: "Pune", version: 3 });
  });

  it("does not bump the version or audit when nothing changes", async () => {
    const before = (await audits(setup, "clinic.profile_updated")).length;
    const res = await owner(setup, "PATCH", "/v1/clinic", { expectedVersion: 3, city: "Pune" });
    expect(res.json()).toMatchObject({ version: 3 });
    expect(await audits(setup, "clinic.profile_updated")).toHaveLength(before);
  });

  it("a stale expectedVersion is 409 stale_version and changes nothing", async () => {
    const res = await owner(setup, "PATCH", "/v1/clinic", { expectedVersion: 1, name: "Other" });
    expect([res.statusCode, problem(res).code]).toEqual([409, "stale_version"]);
    expect((await owner(setup, "GET", "/v1/clinic")).json().name).toBe("Care Clinic");
  });

  it.each([
    ["an empty update", { expectedVersion: 3 }],
    ["an unknown field", { expectedVersion: 3, typo: 1 }],
    ["a blank name", { expectedVersion: 3, name: "   " }],
    ["a phone that is not Indian E.164", { expectedVersion: 3, primaryPhoneE164: "12345" }],
    ["a bad email", { expectedVersion: 3, email: "nope" }],
    ["no expectedVersion", { name: "X" }],
    ["a client-chosen clinic", { expectedVersion: 3, name: "X", clinicId: newId() }],
  ])("rejects %s with 400 validation_failed", async (_name, payload) => {
    const res = await owner(setup, "PATCH", "/v1/clinic", payload);
    expect([res.statusCode, problem(res).code]).toEqual([400, "validation_failed"]);
  });

  it("only the owner can edit: receptionist and doctor get 403 forbidden", async () => {
    for (const who of ["receptionist", "doctor"] as const) {
      const res = await call(active, who, "PATCH", "/v1/clinic", { expectedVersion: 1, name: "X" });
      expect([res.statusCode, problem(res).code]).toEqual([403, "forbidden"]);
    }
  });
});

describe("PATCH /v1/clinic/settings", () => {
  it("updates contact settings and audits them", async () => {
    const res = await owner(setup, "PATCH", "/v1/clinic/settings", {
      expectedVersion: 1,
      receptionPhoneE164: "+911123456789",
      whatsappNumberE164: "+919876543210",
      defaultReminderChannel: "sms",
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().settings).toEqual({
      receptionPhoneE164: "+911123456789",
      whatsappNumberE164: "+919876543210",
      defaultReminderChannel: "sms",
      version: 2,
    });
    const [event] = await audits(setup, "clinic.settings_updated");
    expect(event?.after).toMatchObject({ defaultReminderChannel: "sms" });
  });

  it("is stale-checked on its own version, independent of the profile's", async () => {
    const res = await owner(setup, "PATCH", "/v1/clinic/settings", {
      expectedVersion: 1,
      defaultReminderChannel: "none",
    });
    expect([res.statusCode, problem(res).code]).toEqual([409, "stale_version"]);
  });

  it("the WhatsApp number must be a mobile, not a landline", async () => {
    const res = await owner(setup, "PATCH", "/v1/clinic/settings", {
      expectedVersion: 2,
      whatsappNumberE164: "+911123456789",
    });
    expect(res.statusCode).toBe(400);
  });

  it("clears a number with null", async () => {
    const res = await owner(setup, "PATCH", "/v1/clinic/settings", {
      expectedVersion: 2,
      whatsappNumberE164: null,
    });
    expect(res.json().settings).not.toHaveProperty("whatsappNumberE164");
  });

  it("saves a map link, audits it and returns it, and null clears it", async () => {
    const url = "https://maps.app.goo.gl/abc123";
    const saved = await owner(setup, "PATCH", "/v1/clinic/settings", {
      expectedVersion: 3,
      locationUrl: ` ${url} `,
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().settings.locationUrl).toBe(url);
    const events = await audits(setup, "clinic.settings_updated");
    expect(events.at(-1)?.after).toMatchObject({ locationUrl: url });

    const cleared = await owner(setup, "PATCH", "/v1/clinic/settings", {
      expectedVersion: 4,
      locationUrl: null,
    });
    expect(cleared.json().settings).not.toHaveProperty("locationUrl");
  });

  it.each(["maps.google.com/xyz", "javascript:alert(1)", "ftp://files.example/x", "not a link"])(
    "rejects %s as a map link",
    async (locationUrl) => {
      const res = await owner(setup, "PATCH", "/v1/clinic/settings", {
        expectedVersion: 5,
        locationUrl,
      });
      expect(res.statusCode).toBe(400);
    },
  );
});

describe("clinic hours", () => {
  it("starts empty at version 1", async () => {
    const res = await owner(active, "GET", "/v1/clinic/hours");
    expect(res.json()).toEqual({ hoursVersion: 1, weekly: [] });
  });

  it("replaces the whole week, retiring (not deleting) the previous rows", async () => {
    const first = await owner(setup, "PATCH", "/v1/clinic/hours", {
      expectedVersion: 1,
      weekly: week(1, 2, 3),
    });
    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual({ hoursVersion: 2, weekly: week(1, 2, 3) });

    const split = [
      { weekday: 1, opensAt: "09:00", closesAt: "13:00" },
      { weekday: 1, opensAt: "16:00", closesAt: "20:00" },
      { weekday: 6, opensAt: "10:00", closesAt: "14:00" },
    ];
    const second = await owner(setup, "PATCH", "/v1/clinic/hours", {
      expectedVersion: 2,
      weekly: split,
    });
    expect(second.json()).toEqual({ hoursVersion: 3, weekly: split });
    expect((await owner(setup, "GET", "/v1/clinic/hours")).json().weekly).toEqual(split);

    const [counts] = await suite.fx.admin<{ retired: number; live: number }[]>`
      select count(*) filter (where retired_at is not null)::int as retired,
             count(*) filter (where retired_at is null)::int as live
      from app.clinic_hours where clinic_id = ${setup.id}`;
    expect(counts).toEqual({ retired: 3, live: 3 });

    const events = await audits(setup, "clinic.hours_updated");
    expect(events).toHaveLength(2);
    expect(events[1]?.before).toEqual({ weekly: week(1, 2, 3) });
    expect(events[1]?.after).toEqual({ weekly: split });
  });

  it("two saves from the same version: one wins, the other is 409 stale_version", async () => {
    const [x, y] = await Promise.all([
      owner(setup, "PATCH", "/v1/clinic/hours", { expectedVersion: 3, weekly: week(2) }),
      owner(setup, "PATCH", "/v1/clinic/hours", { expectedVersion: 3, weekly: week(3) }),
    ]);
    expect([x.statusCode, y.statusCode].sort()).toEqual([200, 409]);
    const loser = x.statusCode === 409 ? x : y;
    expect(problem(loser).code).toBe("stale_version");
    const live = (await owner(setup, "GET", "/v1/clinic/hours")).json();
    expect(live.hoursVersion).toBe(4);
    expect(live.weekly).toHaveLength(1); // exactly one week is live, never a mix
  });

  it.each([
    [
      "overlapping blocks",
      [
        { weekday: 1, opensAt: "09:00", closesAt: "13:00" },
        { weekday: 1, opensAt: "12:00", closesAt: "15:00" },
      ],
    ],
    ["an end before the start", [{ weekday: 1, opensAt: "17:00", closesAt: "09:00" }]],
    ["a time off the 5-minute grid", [{ weekday: 1, opensAt: "09:03", closesAt: "17:00" }]],
    ["an invalid weekday", [{ weekday: 8, opensAt: "09:00", closesAt: "17:00" }]],
  ])("rejects %s with 400 and keeps the saved week", async (_name, weekly) => {
    const before = (await owner(setup, "GET", "/v1/clinic/hours")).json();
    const res = await owner(setup, "PATCH", "/v1/clinic/hours", {
      expectedVersion: before.hoursVersion,
      weekly,
    });
    expect([res.statusCode, problem(res).code]).toEqual([400, "validation_failed"]);
    expect((await owner(setup, "GET", "/v1/clinic/hours")).json()).toEqual(before);
  });

  it("receptionist and doctor can read the hours but not change them", async () => {
    expect((await call(active, "receptionist", "GET", "/v1/clinic/hours")).statusCode).toBe(200);
    expect((await call(active, "doctor", "GET", "/v1/clinic/hours")).statusCode).toBe(200);
    const res = await call(active, "receptionist", "PATCH", "/v1/clinic/hours", {
      expectedVersion: 1,
      weekly: [],
    });
    expect([res.statusCode, problem(res).code]).toEqual([403, "forbidden"]);
  });
});

describe("date exceptions", () => {
  const closed = (date: string, id = newId()) => ({ id, date, kind: "closed", note: "Holiday" });

  it("creates with 201, answers a replay of the same id with 200 and the stored row, and audits once", async () => {
    const body = closed(daysAhead(40));
    const first = await owner(setup, "POST", "/v1/clinic/date-exceptions", body);
    expect(first.statusCode).toBe(201);
    expect(first.json()).toEqual({ id: body.id, date: body.date, kind: "closed", note: "Holiday" });
    const replay = await owner(setup, "POST", "/v1/clinic/date-exceptions", body);
    expect(replay.statusCode).toBe(200);
    expect(replay.json()).toEqual(first.json());
    const events = (await audits(setup, "clinic.date_exception_added")).filter(
      (e) => e.entity_id === body.id,
    );
    expect(events).toHaveLength(1);
    expect(JSON.stringify(events[0])).not.toContain("Holiday"); // free text stays out of the audit trail
  });

  it("a second active entry for the same date is 409 date_exception_exists", async () => {
    const date = daysAhead(41);
    expect(
      (await owner(setup, "POST", "/v1/clinic/date-exceptions", closed(date))).statusCode,
    ).toBe(201);
    const res = await owner(setup, "POST", "/v1/clinic/date-exceptions", closed(date));
    expect([res.statusCode, problem(res).code]).toEqual([409, "date_exception_exists"]);
  });

  it("rejects a past date, and modified hours without times", async () => {
    const past = await owner(setup, "POST", "/v1/clinic/date-exceptions", closed("2000-01-01"));
    expect([past.statusCode, problem(past).code]).toEqual([400, "validation_failed"]);
    const noTimes = await owner(setup, "POST", "/v1/clinic/date-exceptions", {
      id: newId(),
      date: daysAhead(50),
      kind: "modified_hours",
    });
    expect(noTimes.statusCode).toBe(400);
  });

  it("an id that belongs to another clinic is refused, and does not reveal that row", async () => {
    const date = daysAhead(60);
    const foreign = closed(date);
    expect((await owner(active, "POST", "/v1/clinic/date-exceptions", foreign)).statusCode).toBe(
      201,
    );
    const res = await owner(setup, "POST", "/v1/clinic/date-exceptions", {
      ...foreign,
      date: daysAhead(61),
    });
    expect([res.statusCode, problem(res).code]).toEqual([400, "validation_failed"]);
    expect(JSON.stringify(res.json())).not.toContain(date);
  });

  it("lists upcoming active entries by date, in pages, without cancelled or past ones", async () => {
    const c = await suite.fx.seedClinic({ users: { owner: { roles: ["owner"] } } });
    const dates = [daysAhead(12), daysAhead(10), daysAhead(11), daysAhead(13)];
    const ids: Record<string, string> = {};
    for (const date of dates) {
      const body = closed(date);
      ids[date] = body.id;
      await call(c, "owner", "POST", "/v1/clinic/date-exceptions", body);
    }
    await suite.fx
      .admin`insert into app.clinic_date_exceptions (id, clinic_id, date, kind, created_by)
      values (${newId()}, ${c.id}, '2000-01-01', 'closed', ${c.users.owner.id})`; // already past
    await call(c, "owner", "POST", `/v1/clinic/date-exceptions/${ids[dates[3] as string]}/cancel`);

    const page1 = (await call(c, "owner", "GET", "/v1/clinic/date-exceptions?limit=2")).json();
    expect(page1.items.map((e: { date: string }) => e.date)).toEqual([
      daysAhead(10),
      daysAhead(11),
    ]);
    const page2 = (
      await call(c, "owner", "GET", `/v1/clinic/date-exceptions?limit=2&cursor=${page1.nextCursor}`)
    ).json();
    expect(page2.items.map((e: { date: string }) => e.date)).toEqual([daysAhead(12)]);
    expect(page2).not.toHaveProperty("nextCursor");
  });

  it("rejects a malformed cursor and an out-of-range limit", async () => {
    for (const q of ["cursor=garbage", "limit=0", "limit=101"]) {
      const res = await owner(setup, "GET", `/v1/clinic/date-exceptions?${q}`);
      expect([res.statusCode, problem(res).code]).toEqual([400, "validation_failed"]);
    }
  });

  it("cancels once; cancelling again is 409 invalid_transition; the date can be used again", async () => {
    const date = daysAhead(70);
    const body = closed(date);
    await owner(setup, "POST", "/v1/clinic/date-exceptions", body);
    const url = `/v1/clinic/date-exceptions/${body.id}/cancel`;
    expect((await owner(setup, "POST", url)).statusCode).toBe(200);
    const again = await owner(setup, "POST", url);
    expect([again.statusCode, problem(again).code]).toEqual([409, "invalid_transition"]);
    expect(await audits(setup, "clinic.date_exception_cancelled")).toEqual(
      expect.arrayContaining([expect.objectContaining({ entity_id: body.id })]),
    );
    expect(
      (await owner(setup, "POST", "/v1/clinic/date-exceptions", closed(date))).statusCode,
    ).toBe(201);
  });

  it("cancelling an unknown id is 404 not_found", async () => {
    const res = await owner(setup, "POST", `/v1/clinic/date-exceptions/${newId()}/cancel`);
    expect([res.statusCode, problem(res).code]).toEqual([404, "not_found"]);
  });
});

describe("setup checklist and status", () => {
  let c: FixtureClinic<"owner" | "doctor" | "receptionist">;
  const status = async () => (await call(c, "owner", "GET", "/v1/clinic/setup")).json();
  const done = (s: { items: { item: string; done: boolean }[] }) =>
    Object.fromEntries(s.items.map((i) => [i.item, i.done]));

  beforeAll(async () => {
    c = await suite.fx.seedClinic({
      subscription: "inactive",
      users: {
        owner: { roles: ["owner"] },
        doctor: { roles: ["doctor"] },
        receptionist: { roles: ["receptionist"] },
      },
    });
  });

  it("a fresh clinic has an owner and a receptionist, and nothing else", async () => {
    const s = await status();
    expect(s.status).toBe("setup_incomplete");
    expect(s.isComplete).toBe(false);
    expect(done(s)).toEqual({
      clinic_profile: false,
      owner_account: true,
      doctor: false,
      receptionist: true,
      clinic_hours: false,
    });
  });

  it("moves to pending_activation when the last item is done, and audits the change", async () => {
    const [doctor] = await suite.fx.admin<{ id: string }[]>`
      select id from app.doctor_profiles where clinic_id = ${c.id}`;
    await suite.fx
      .admin`insert into app.doctor_schedule_blocks (id, clinic_id, doctor_id, weekday, starts_at, ends_at, created_by)
      values (${newId()}, ${c.id}, ${doctor?.id ?? ""}, 1, '09:00', '12:00', ${c.users.owner.id})`;
    await call(c, "owner", "PATCH", "/v1/clinic", {
      expectedVersion: 1,
      name: "Ready Clinic",
      address: "1 Road",
      city: "Pune",
      primaryPhoneE164: "+912012345678",
    });
    expect((await status()).status).toBe("setup_incomplete"); // hours still missing

    await call(c, "owner", "PATCH", "/v1/clinic/hours", { expectedVersion: 1, weekly: week(1, 2) });
    const s = await status();
    expect([s.status, s.isComplete]).toEqual(["pending_activation", true]);
    const events = await audits(c, "clinic.setup_status_changed");
    expect(events.map((e) => [e.before, e.after])).toEqual([
      [{ setupStatus: "setup_incomplete" }, { setupStatus: "pending_activation" }],
    ]);
  });

  it("falls back to setup_incomplete when an item is undone", async () => {
    await call(c, "owner", "PATCH", "/v1/clinic/hours", { expectedVersion: 2, weekly: [] });
    expect((await status()).status).toBe("setup_incomplete");
    expect(await audits(c, "clinic.setup_status_changed")).toHaveLength(2);
  });

  it("a clinic the admin has activated stays active, and no status change is audited", async () => {
    await suite.fx.admin`update app.clinics set setup_status = 'active' where id = ${c.id}`;
    const before = (await audits(c, "clinic.setup_status_changed")).length;
    await call(c, "owner", "PATCH", "/v1/clinic", { expectedVersion: 2, address: null });
    expect((await status()).status).toBe("active");
    expect(await audits(c, "clinic.setup_status_changed")).toHaveLength(before);
  });

  it("only the owner can read the checklist", async () => {
    const res = await call(active, "receptionist", "GET", "/v1/clinic/setup");
    expect([res.statusCode, problem(res).code]).toEqual([403, "forbidden"]);
  });
});

describe("access to setup while the clinic is not active", () => {
  it("the owner works in an inactive clinic; the receptionist sees clinic_inactive", async () => {
    expect((await owner(setup, "GET", "/v1/clinic")).statusCode).toBe(200);
    const res = await call(setup, "receptionist", "GET", "/v1/clinic");
    expect([res.statusCode, problem(res).code]).toEqual([403, "clinic_inactive"]);
  });

  it("nobody works in a suspended clinic, owner included", async () => {
    const c = await suite.fx.seedClinic({
      suspended: true,
      users: { owner: { roles: ["owner"] } },
    });
    const res = await call(c, "owner", "GET", "/v1/clinic");
    expect([res.statusCode, problem(res).code]).toEqual([403, "clinic_inactive"]);
  });
});
