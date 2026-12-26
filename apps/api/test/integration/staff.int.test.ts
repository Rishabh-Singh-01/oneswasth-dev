import { newId, Problem } from "@oneswasth/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FixtureClinic } from "./helpers/fixtures";
import { useApiSuite } from "./helpers/suite";

const suite = useApiSuite();

type Clinic = { id: string; users: Record<string, { token: string; id: string; mobile: string }> };
type Method = "GET" | "PATCH" | "POST";

const call = (c: Clinic, who: string, method: Method, url: string, payload?: object) =>
  suite.app.inject({
    method,
    url,
    headers: { authorization: `Bearer ${c.users[who]?.token}` },
    ...(payload ? { payload } : {}),
  });
const problem = (res: { json(): unknown }) => Problem.parse(res.json());
const audits = (c: Clinic, action: string) =>
  suite.fx
    .admin`select * from app.audit_events where clinic_id = ${c.id} and action = ${action} order by at`;
/** The membership id of a user's role, which is also the doctor's / receptionist's id. */
const memberId = async (c: Clinic, who: string, role: string): Promise<string> => {
  const rows = await suite.fx.admin`
    select id from app.clinic_memberships
    where clinic_id = ${c.id} and user_id = ${c.users[who]?.id ?? ""} and role = ${role}::app.membership_role`;
  return (rows[0]?.id as string | undefined) ?? "";
};
const week = (...days: number[]) =>
  days.map((weekday) => ({ weekday, startsAt: "09:00", endsAt: "13:00" }));
const setupStatus = async (c: Clinic) =>
  (await suite.fx.admin`select setup_status from app.clinics where id = ${c.id}`)[0]?.setup_status;

const seed = (subscription: "active" | "inactive" = "active") =>
  suite.fx.seedClinic({
    subscription,
    users: {
      owner: { roles: ["owner"] },
      ownerDoctor: { roles: ["owner", "doctor"] },
      doctor: { roles: ["doctor"] },
      receptionist: { roles: ["receptionist"] },
    },
  });

describe("doctors: list and detail", () => {
  let c: FixtureClinic<"owner" | "ownerDoctor" | "doctor" | "receptionist">;
  let other: FixtureClinic<"owner" | "ownerDoctor" | "doctor" | "receptionist">;
  beforeAll(async () => {
    [c, other] = await Promise.all([seed(), seed()]);
  });

  it.each(["owner", "receptionist", "doctor"])(
    "%s sees the clinic's doctors, in the order they were added",
    async (who) => {
      const res = await call(c, who, "GET", "/v1/doctors");
      expect(res.statusCode).toBe(200);
      const items = res.json().items;
      expect(items.map((d: { id: string }) => d.id)).toEqual([
        await memberId(c, "ownerDoctor", "doctor"),
        await memberId(c, "doctor", "doctor"),
      ]);
      expect(items[0]).toMatchObject({
        fullName: "User ownerDoctor",
        roles: ["owner", "doctor"],
        status: "active",
        slotMinutes: 10,
        weeklyBlockCount: 0,
      });
      expect(items[1].roles).toEqual(["doctor"]);
      expect(res.json()).not.toHaveProperty("nextCursor");
    },
  );

  it("pages by cursor and never shows another clinic's doctors", async () => {
    const p1 = (await call(c, "owner", "GET", "/v1/doctors?limit=1")).json();
    expect(p1.items).toHaveLength(1);
    const p2 = (
      await call(c, "owner", "GET", `/v1/doctors?limit=1&cursor=${p1.nextCursor}`)
    ).json();
    expect(p2.items).toHaveLength(1);
    expect(p2).not.toHaveProperty("nextCursor");
    const foreign = await memberId(other, "doctor", "doctor");
    const all = (await call(c, "owner", "GET", "/v1/doctors")).json().items;
    expect(all.map((d: { id: string }) => d.id)).not.toContain(foreign);
  });

  it("detail has the profile fields, the active blocks and the version", async () => {
    const id = await memberId(c, "doctor", "doctor");
    const res = await call(c, "receptionist", "GET", `/v1/doctors/${id}`);
    expect(res.json()).toMatchObject({
      id,
      status: "active",
      blocks: [],
      version: 1,
      slotMinutes: 10,
    });
  });

  it("an id that is not a doctor of this clinic is 404: a receptionist, a foreign doctor, a stranger", async () => {
    for (const id of [
      await memberId(c, "receptionist", "receptionist"),
      await memberId(other, "doctor", "doctor"),
      newId(),
    ]) {
      const res = await call(c, "owner", "GET", `/v1/doctors/${id}`);
      expect([res.statusCode, problem(res).code]).toEqual([404, "not_found"]);
    }
  });

  it("a malformed id is 400, not 404", async () => {
    const res = await call(c, "owner", "GET", "/v1/doctors/not-a-uuid");
    expect([res.statusCode, problem(res).code]).toEqual([400, "validation_failed"]);
  });
});

describe("doctors: profile", () => {
  let c: FixtureClinic<"owner" | "ownerDoctor" | "doctor" | "receptionist">;
  let id: string;
  beforeAll(async () => {
    c = await seed();
    id = await memberId(c, "doctor", "doctor");
  });
  const patch = (payload: object, who = "owner") =>
    call(c, who, "PATCH", `/v1/doctors/${id}`, payload);

  it("updates the profile, bumps the version and audits the change", async () => {
    const res = await patch({
      expectedVersion: 1,
      specialization: " Paediatrics ",
      registrationNumber: "MH-12345",
      room: "Room 2",
      slotMinutes: 15,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      specialization: "Paediatrics",
      registrationNumber: "MH-12345",
      room: "Room 2",
      slotMinutes: 15,
      version: 2,
    });
    const [event] = await audits(c, "doctor.profile_updated");
    expect(event).toMatchObject({ entity_type: "doctor", entity_id: id });
    expect(event?.after).toMatchObject({ specialization: "Paediatrics", slotMinutes: 15 });
  });

  it("clears a field with null, and a stale version is 409 stale_version", async () => {
    expect((await patch({ expectedVersion: 2, room: null })).json()).not.toHaveProperty("room");
    const stale = await patch({ expectedVersion: 2, room: "Room 9" });
    expect([stale.statusCode, problem(stale).code]).toEqual([409, "stale_version"]);
  });

  it.each([
    ["a slot length off the grid", { expectedVersion: 3, slotMinutes: 12 }],
    ["an empty update", { expectedVersion: 3 }],
    ["a name field (names are the user's own)", { expectedVersion: 3, fullName: "X" }],
  ])("rejects %s", async (_n, payload) => {
    expect((await patch(payload)).statusCode).toBe(400);
  });

  it("only the owner may edit", async () => {
    for (const who of ["receptionist", "doctor"]) {
      const res = await patch({ expectedVersion: 3, room: "X" }, who);
      expect([res.statusCode, problem(res).code]).toEqual([403, "forbidden"]);
    }
  });
});

describe("doctors: weekly schedule and setup status", () => {
  let c: FixtureClinic<"owner" | "ownerDoctor" | "doctor" | "receptionist">;
  let id: string;
  beforeAll(async () => {
    c = await seed("inactive");
    id = await memberId(c, "doctor", "doctor");
    // Everything but the doctor's schedule is done, so the schedule decides the status.
    await call(c, "owner", "PATCH", "/v1/clinic", {
      expectedVersion: 1,
      address: "1 Road",
      city: "Pune",
      primaryPhoneE164: "+912012345678",
    });
    await call(c, "owner", "PATCH", "/v1/clinic/hours", {
      expectedVersion: 1,
      weekly: [{ weekday: 1, opensAt: "09:00", closesAt: "17:00" }],
    });
  });
  const put = (blocks: object[], expectedVersion: number, who = "owner") =>
    call(c, who, "PATCH", `/v1/doctors/${id}/schedule`, { expectedVersion, blocks });

  it("starts incomplete: no doctor has a schedule", async () => {
    expect(await setupStatus(c)).toBe("setup_incomplete");
  });

  it("saving the first block completes setup; the old rows are retired, not deleted", async () => {
    const first = await put(week(1, 2), 1);
    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({ blocks: week(1, 2), weeklyBlockCount: 2, version: 2 });
    expect(await setupStatus(c)).toBe("pending_activation");

    const split = [
      { weekday: 1, startsAt: "09:00", endsAt: "11:00" },
      { weekday: 1, startsAt: "15:00", endsAt: "18:00" },
    ];
    expect((await put(split, 2)).json().blocks).toEqual(split);
    const [counts] = await suite.fx.admin<{ retired: number; live: number }[]>`
      select count(*) filter (where retired_at is not null)::int as retired,
             count(*) filter (where retired_at is null)::int as live
      from app.doctor_schedule_blocks where doctor_id = ${id}`;
    expect(counts).toEqual({ retired: 2, live: 2 });
    const events = await audits(c, "doctor.schedule_updated");
    expect(events).toHaveLength(2);
    expect(events[1]?.before).toEqual({ weekly: week(1, 2) });
  });

  it("two saves from the same version: one wins, the other is 409", async () => {
    const [x, y] = await Promise.all([put(week(3), 3), put(week(4), 3)]);
    expect([x.statusCode, y.statusCode].sort()).toEqual([200, 409]);
    const live = (await call(c, "owner", "GET", `/v1/doctors/${id}`)).json();
    expect(live.blocks).toHaveLength(1);
    expect(live.version).toBe(4);
  });

  it.each([
    [
      "overlapping blocks",
      [
        { weekday: 1, startsAt: "09:00", endsAt: "12:00" },
        { weekday: 1, startsAt: "11:00", endsAt: "13:00" },
      ],
    ],
    ["an end before the start", [{ weekday: 2, startsAt: "12:00", endsAt: "09:00" }]],
  ])("rejects %s and keeps the saved week", async (_n, blocks) => {
    const before = (await call(c, "owner", "GET", `/v1/doctors/${id}`)).json();
    const res = await put(blocks, before.version);
    expect([res.statusCode, problem(res).code]).toEqual([400, "validation_failed"]);
    expect((await call(c, "owner", "GET", `/v1/doctors/${id}`)).json().blocks).toEqual(
      before.blocks,
    );
  });

  it("an empty week is allowed, and setup reopens", async () => {
    const version = (await call(c, "owner", "GET", `/v1/doctors/${id}`)).json().version;
    expect((await put([], version)).json().blocks).toEqual([]);
    expect(await setupStatus(c)).toBe("setup_incomplete");
  });

  it("the doctor themself, and the receptionist, cannot change a schedule while the clinic is inactive", async () => {
    for (const who of ["doctor", "receptionist"]) {
      expect(problem(await put(week(1), 1, who)).code).toBe("clinic_inactive");
    }
  });

  it("the clinic's weekly hours do not constrain a doctor's blocks", async () => {
    const version = (await call(c, "owner", "GET", `/v1/doctors/${id}`)).json().version;
    // clinic is open Monday 09:00-17:00 only; Sunday evening is accepted
    const res = await put([{ weekday: 7, startsAt: "20:00", endsAt: "22:00" }], version);
    expect(res.statusCode).toBe(200);
  });
});

describe("deactivating and reactivating a doctor", () => {
  let c: FixtureClinic<"owner" | "ownerDoctor" | "doctor" | "receptionist">;
  beforeAll(async () => {
    c = await seed();
  });
  const post = (id: string, action: string, who = "owner") =>
    call(c, who, "POST", `/v1/doctors/${id}/${action}`);

  it("the impact preview counts what is left, and says whether setup would reopen", async () => {
    const id = await memberId(c, "doctor", "doctor");
    expect((await call(c, "owner", "GET", `/v1/doctors/${id}/deactivation-impact`)).json()).toEqual(
      {
        activeDoctorsAfter: 1,
        setupBecomesIncomplete: false,
        isSelf: false,
        weeklyBlocksKept: 0,
        waitingVisits: 0,
        consultingVisits: 0,
        upcomingAppointments: 0,
        activeFollowUps: 0,
      },
    );
    const own = await memberId(c, "ownerDoctor", "doctor");
    expect(
      (await call(c, "ownerDoctor", "GET", `/v1/doctors/${own}/deactivation-impact`)).json().isSelf,
    ).toBe(true);
  });

  it("setupBecomesIncomplete is true only when the clinic was complete and this doctor is the last scheduled one", async () => {
    const full = await seed("inactive");
    const only = await memberId(full, "doctor", "doctor");
    await call(full, "owner", "PATCH", "/v1/clinic", {
      expectedVersion: 1,
      address: "1 Road",
      city: "Pune",
      primaryPhoneE164: "+912012345678",
    });
    await call(full, "owner", "PATCH", "/v1/clinic/hours", {
      expectedVersion: 1,
      weekly: [{ weekday: 1, opensAt: "09:00", closesAt: "17:00" }],
    });
    await call(full, "owner", "PATCH", `/v1/doctors/${only}/schedule`, {
      expectedVersion: 1,
      blocks: week(1),
    });
    expect(await setupStatus(full)).toBe("pending_activation");

    const impact = (
      await call(full, "owner", "GET", `/v1/doctors/${only}/deactivation-impact`)
    ).json();
    expect(impact).toMatchObject({
      activeDoctorsAfter: 1,
      setupBecomesIncomplete: true,
      weeklyBlocksKept: 1,
    });
    // the owner + doctor has no schedule, so deactivating them changes nothing for setup
    const unscheduled = await memberId(full, "ownerDoctor", "doctor");
    expect(
      (await call(full, "owner", "GET", `/v1/doctors/${unscheduled}/deactivation-impact`)).json()
        .setupBecomesIncomplete,
    ).toBe(false);
  });

  it("deactivating blocks that doctor's next request, keeps the user account and the schedule, and audits it", async () => {
    const id = await memberId(c, "doctor", "doctor");
    const before = await call(c, "doctor", "GET", "/v1/me");
    expect(before.statusCode).toBe(200);

    const res = await post(id, "deactivate");
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id, status: "deactivated" });

    const after = await call(c, "doctor", "GET", "/v1/me"); // same token
    expect([after.statusCode, problem(after).code]).toEqual([403, "forbidden"]);
    const [user] = await suite.fx
      .admin`select status from app.users where id = ${c.users.doctor?.id}`;
    expect(user?.status).toBe("active");
    const [event] = await audits(c, "membership.deactivated");
    expect(event).toMatchObject({ entity_type: "membership", entity_id: id });
    expect(event?.after).toMatchObject({ status: "deactivated", role: "doctor" });
    // still listed, with its status
    const listed = (await call(c, "owner", "GET", "/v1/doctors")).json().items;
    expect(listed.find((d: { id: string }) => d.id === id)?.status).toBe("deactivated");
  });

  it("deactivating twice is 409 invalid_transition; reactivating restores access", async () => {
    const id = await memberId(c, "doctor", "doctor");
    const again = await post(id, "deactivate");
    expect([again.statusCode, problem(again).code]).toEqual([409, "invalid_transition"]);
    expect((await post(id, "reactivate")).json().status).toBe("active");
    expect((await call(c, "doctor", "GET", "/v1/me")).statusCode).toBe(200);
    const twice = await post(id, "reactivate");
    expect(problem(twice).code).toBe("invalid_transition");
  });

  it("an owner + doctor can drop their own doctor role and keeps owner access", async () => {
    const id = await memberId(c, "ownerDoctor", "doctor");
    expect((await post(id, "deactivate", "ownerDoctor")).statusCode).toBe(200);
    const me = await call(c, "ownerDoctor", "GET", "/v1/me");
    expect(me.statusCode).toBe(200);
    expect(me.json().roles).toEqual(["owner"]);
    expect((await call(c, "ownerDoctor", "GET", "/v1/clinic/setup")).statusCode).toBe(200);
  });

  it("an account the admin deactivated cannot be reactivated from the app", async () => {
    const id = await memberId(c, "doctor", "doctor");
    await post(id, "deactivate");
    await suite.fx.platform.deactivateUser({ mobile: c.users.doctor?.mobile ?? "" });
    const res = await post(id, "reactivate");
    expect([res.statusCode, problem(res).code]).toEqual([409, "invalid_transition"]);
  });

  it("an id that is not a doctor is 404 on every command", async () => {
    const recId = await memberId(c, "receptionist", "receptionist");
    for (const url of [`/v1/doctors/${recId}/deactivate`, `/v1/doctors/${newId()}/reactivate`]) {
      const res = await call(c, "owner", "POST", url);
      expect([res.statusCode, problem(res).code]).toEqual([404, "not_found"]);
    }
  });
});

describe("receptionists", () => {
  let c: FixtureClinic<"owner" | "ownerDoctor" | "doctor" | "receptionist">;
  let id: string;
  beforeAll(async () => {
    c = await seed();
    id = await memberId(c, "receptionist", "receptionist");
  });
  const post = (rid: string, action: string, who = "owner") =>
    call(c, who, "POST", `/v1/receptionists/${rid}/${action}`);

  it("lists the receptionists with name, mobile and status", async () => {
    const res = await call(c, "doctor", "GET", "/v1/receptionists");
    expect(res.json().items).toEqual([
      {
        id,
        fullName: "User receptionist",
        mobileE164: c.users.receptionist?.mobile,
        status: "active",
      },
    ]);
  });

  it("deactivating blocks their next request and reopens setup; the account stays", async () => {
    expect((await call(c, "receptionist", "GET", "/v1/clinic")).statusCode).toBe(200);
    const res = await post(id, "deactivate");
    expect(res.json()).toMatchObject({ id, status: "deactivated" });
    expect(problem(await call(c, "receptionist", "GET", "/v1/clinic")).code).toBe("forbidden");
    const [user] = await suite.fx
      .admin`select status from app.users where id = ${c.users.receptionist?.id}`;
    expect(user?.status).toBe("active");
    expect(problem(await post(id, "deactivate")).code).toBe("invalid_transition");
  });

  it("only one receptionist can be active: reactivating while another is active is 409 receptionist_already_active", async () => {
    // A second receptionist, as the admin CLI would add after the first was deactivated.
    const second = newId();
    const mobile = `+9197${Math.floor(Math.random() * 1e8)
      .toString()
      .padStart(8, "0")}`;
    await suite.fx
      .admin`insert into app.users (id, full_name, mobile_e164) values (${second}, 'Second', ${mobile})`;
    await suite.fx.admin`insert into app.clinic_memberships (id, clinic_id, user_id, role)
      values (${newId()}, ${c.id}, ${second}, 'receptionist')`;
    const res = await post(id, "reactivate");
    expect([res.statusCode, problem(res).code]).toEqual([409, "receptionist_already_active"]);
  });

  it("a doctor's id on a receptionist route is 404, and non-owners are forbidden", async () => {
    const doctorId = await memberId(c, "doctor", "doctor");
    expect(problem(await post(doctorId, "deactivate")).code).toBe("not_found");
    for (const who of ["doctor", "receptionist"]) {
      expect(problem(await post(id, "reactivate", who)).code).toBe("forbidden");
    }
  });
});

afterAll(async () => {
  // Rows created with raw SQL above are not tracked by the fixtures.
  await suite.fx.admin`delete from app.clinic_memberships where user_id in
    (select id from app.users where full_name = 'Second')`;
  await suite.fx
    .admin`delete from app.users where full_name = 'Second' and mobile_e164 like '+9197%'`;
});
