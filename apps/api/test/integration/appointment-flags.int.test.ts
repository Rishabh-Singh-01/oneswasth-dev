import { newId } from "@oneswasth/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { appointmentKit } from "./helpers/appointment-kit";
import { problem, type QueueClinic } from "./helpers/queue-kit";
import { useApiSuite } from "./helpers/suite";

const suite = useApiSuite();
const kit = appointmentKit(suite);
const { at, book, bookToday, dayFromNow, done, patch, row } = kit;
const { call, doctorId } = kit.queue;

const WEEK = [1, 2, 3, 4, 5, 6, 7];

let c: QueueClinic;
let drA: string;
beforeEach(async () => {
  c = await kit.seedClinic();
  drA = doctorId(c, "drA");
});

const flagOf = async (a: { id: string }) => (await row(a.id))?.attention_reason;

async function setSchedule(from: string, to: string) {
  const { version } = (await call(c, "GET", `/doctors/${drA}`, undefined, "owner")).json();
  const blocks = WEEK.map((weekday) => ({ weekday, startsAt: from, endsAt: to }));
  const url = `/doctors/${drA}/schedule`;
  const res = await patch(c, url, { expectedVersion: version, blocks }, "owner");
  expect(res.statusCode).toBe(200);
}

const owner = async (url: string, payload?: object) => {
  const res = await call(c, "POST", url, payload, "owner");
  expect(res.statusCode).toBeLessThan(300);
  return res.json();
};

describe("a change flags who no longer fits, and nothing else changes", () => {
  it("a new weekly schedule: only that doctor's, and going back clears it", async () => {
    const [early, late] = [await book(c), await book(c, { startsAt: at("11:30") })];
    const other = await book(c, { doctorId: doctorId(c, "drB"), startsAt: at("11:30") });
    await setSchedule("09:00", "11:00");
    expect([await flagOf(early), await flagOf(late), await flagOf(other)]).toEqual([
      null,
      "outside_schedule",
      null,
    ]);
    expect(await row(late.id)).toMatchObject({ status: "scheduled", version: 2 });
    const list = (await call(c, "GET", "/appointments/attention")).json();
    expect(list.items).toMatchObject([{ id: late.id, attentionReason: "outside_schedule" }]);
    const mine = (await call(c, "GET", "/appointments/mine", undefined, "drA")).json();
    expect(mine.flaggedCount).toBe(1);
    // The doctor's warning is on Upcoming: a flagged one of today does not count.
    const today = await bookToday(c);
    await suite.fx
      .admin`update app.appointments set attention_reason = 'outside_schedule' where id = ${today.id}`;
    const again = (await call(c, "GET", "/appointments/mine", undefined, "drA")).json();
    expect([again.todayCount, again.flaggedCount]).toEqual([1, 1]);
    await suite.fx
      .admin`update app.appointments set attention_reason = null where id = ${today.id}`;

    const audits = await suite.fx.admin`select after from app.audit_events
      where clinic_id = ${c.id} and action = 'appointment.flagged'`;
    expect(audits.map((r) => r.after)).toEqual([{ outside_schedule: [late.id] }]);

    await setSchedule("09:00", "12:00");
    expect(await flagOf(late)).toBeNull();
  });

  it("a holiday and its cancellation: every doctor's", async () => {
    const all = [await book(c), await book(c, { doctorId: doctorId(c, "drB") })];
    const nextDay = await book(c, { startsAt: at("10:00", 2) });
    const holiday = { id: newId(), date: dayFromNow(1), kind: "closed" };
    await owner("/clinic/date-exceptions", holiday);
    expect(await Promise.all(all.map(flagOf))).toEqual(["clinic_closed", "clinic_closed"]);
    expect(await flagOf(nextDay)).toBeNull();
    await owner(`/clinic/date-exceptions/${holiday.id}/cancel`);
    expect(await Promise.all(all.map(flagOf))).toEqual([null, null]);
  });

  it("new clinic hours", async () => {
    const a = await book(c, { startsAt: at("11:30") });
    const { hoursVersion } = (await call(c, "GET", "/clinic/hours", undefined, "owner")).json();
    const weekly = WEEK.map((weekday) => ({ weekday, opensAt: "09:00", closesAt: "11:00" }));
    const res = await patch(c, "/clinic/hours", { expectedVersion: hoursVersion, weekly }, "owner");
    expect(res.statusCode).toBe(200);
    expect(await flagOf(a)).toBe("outside_schedule");
  });

  it("deactivating the doctor, and bringing them back", async () => {
    const a = await book(c);
    await owner(`/doctors/${drA}/deactivate`);
    expect(await flagOf(a)).toBe("doctor_inactive");
    await owner(`/doctors/${drA}/reactivate`);
    expect(await flagOf(a)).toBeNull();
    await suite.fx.platform.deactivateUser({ mobile: c.users.drA.mobile });
    expect(await flagOf(a)).toBe("doctor_inactive");
    await suite.fx.platform.reactivateUser({ mobile: c.users.drA.mobile });
    expect(await flagOf(a)).toBeNull();
  });

  it("Absent: today's coming ones only; Delayed and Temporarily unavailable flag nothing", async () => {
    await suite.fx
      .admin`update app.clinic_hours set opens_at = '00:00', closes_at = '23:59' where clinic_id = ${c.id}`;
    await suite.fx
      .admin`update app.doctor_schedule_blocks set starts_at = '00:00', ends_at = '23:59' where clinic_id = ${c.id}`;
    const [today, past, tomorrow] = [
      await bookToday(c, 30),
      await bookToday(c, -60),
      await book(c),
    ];
    const flags = () => Promise.all([today, past, tomorrow].map(flagOf));
    let expectedStatus = "available";
    const set = async (status: string) => {
      const res = await call(c, "POST", `/doctors/${drA}/availability`, { status, expectedStatus });
      expect(res.statusCode).toBe(200);
      expectedStatus = status;
    };
    await set("delayed");
    await set("temporarily_unavailable");
    expect(await flags()).toEqual([null, null, null]);
    await set("absent");
    expect(await flags()).toEqual(["doctor_absent", null, null]);
    await set("available");
    expect(await flags()).toEqual([null, null, null]);
  });
});

describe("keeping a flagged appointment", () => {
  it("stays kept for that reason, not for another, until it has fitted again", async () => {
    const a = await book(c, { startsAt: at("11:30") });
    expect(problem(await kit.act(c, a, "keep"))).toEqual([409, "invalid_transition"]);
    await setSchedule("09:00", "11:00");
    const kept = await done(c, { ...a, version: 2 }, "keep");
    expect([kept.attentionReason, kept.version]).toEqual([undefined, 3]);
    await setSchedule("09:00", "10:30");
    expect(await row(a.id)).toMatchObject({ attention_reason: null, version: 3 });
    const holiday = { id: newId(), date: dayFromNow(1), kind: "closed" };
    await owner("/clinic/date-exceptions", holiday);
    expect(await flagOf(a)).toBe("clinic_closed");
    await owner(`/clinic/date-exceptions/${holiday.id}/cancel`);
    expect(await flagOf(a)).toBeNull();
    await setSchedule("09:00", "12:00");
    await setSchedule("09:00", "11:00");
    expect(await flagOf(a)).toBe("outside_schedule");
  });

  it("rescheduling settles it", async () => {
    const a = await book(c, { startsAt: at("11:30") });
    await setSchedule("09:00", "11:00");
    const moved = await patch(c, `/appointments/${a.id}`, {
      expectedVersion: 2,
      startsAt: at("10:00"),
    });
    expect([moved.statusCode, moved.json().attentionReason]).toEqual([200, undefined]);
  });

  it("an undone cancellation is flagged when it no longer fits", async () => {
    const a = await done(c, await book(c, { startsAt: at("11:30") }), "cancel");
    await setSchedule("09:00", "11:00");
    expect((await done(c, a, "correct")).attentionReason).toBe("outside_schedule");
  });
});

describe("a doctor's leave and special days", () => {
  const url = () => `/doctors/${drA}/date-exceptions`;

  it("leave flags that day; cancelling it clears the flags", async () => {
    const a = await book(c);
    const leave = { id: newId(), date: dayFromNow(1), kind: "unavailable", note: "Conference" };
    expect(await owner(url(), leave)).toEqual(leave);
    expect(await flagOf(a)).toBe("doctor_on_leave");
    expect((await call(c, "POST", url(), leave, "owner")).statusCode).toBe(200);
    const twice = await call(c, "POST", url(), { ...leave, id: newId() }, "owner");
    expect(problem(twice)).toEqual([409, "date_exception_exists"]);
    expect((await call(c, "GET", url(), undefined, "drB")).json().items).toEqual([leave]);
    await owner(`${url()}/${leave.id}/cancel`);
    expect(await flagOf(a)).toBeNull();
    const again = await call(c, "POST", `${url()}/${leave.id}/cancel`, undefined, "owner");
    expect(problem(again)).toEqual([409, "invalid_transition"]);
    expect((await call(c, "GET", url(), undefined, "owner")).json().items).toEqual([]);
  });

  it("other hours replace the day's schedule, within the clinic's hours", async () => {
    const special = { date: dayFromNow(1), kind: "modified_hours" };
    await owner(url(), { id: newId(), ...special, startsAt: "11:30", endsAt: "14:00" });
    expect((await kit.slots(c)).slots).toEqual([at("11:30"), at("11:45")]);
  });

  it("not in the past, and not under another doctor", async () => {
    const past = { id: newId(), date: dayFromNow(-1), kind: "unavailable" };
    expect(problem(await call(c, "POST", url(), past, "owner"))).toEqual([
      400,
      "validation_failed",
    ]);
    const leave = { id: newId(), date: dayFromNow(3), kind: "unavailable" };
    await owner(url(), leave);
    const other = `/doctors/${doctorId(c, "drB")}/date-exceptions/${leave.id}/cancel`;
    expect(problem(await call(c, "POST", other, undefined, "owner"))).toEqual([404, "not_found"]);
  });
});
