import { newId } from "@oneswasth/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { appointmentKit } from "./helpers/appointment-kit";
import type { QueueClinic } from "./helpers/queue-kit";
import { useApiSuite } from "./helpers/suite";

const suite = useApiSuite();
const kit = appointmentKit(suite);
const { act, at, book, bookToday, dayFromNow, done, patch, slots, tryBook } = kit;
const { call, doctorId, patient } = kit.queue;

let c: QueueClinic;
let drA: string;
beforeEach(async () => {
  c = await kit.seedClinic();
  drA = doctorId(c, "drA");
});

type Answer = { statusCode: number; json(): { code?: string } };
const codes = (all: readonly Answer[]) => all.map((r) => r.statusCode).sort();
/** Nothing may end in a deadlock (500), a lock timeout (503) or any other surprise. */
const expectOnly = (all: readonly Answer[], allowed: number[]) =>
  expect(codes(all).filter((s) => !allowed.includes(s))).toEqual([]);

const FIVE = ["09:00", "09:15", "09:30", "09:45", "10:00"];
const bookings = () => FIVE.map((time) => tryBook(c, { startsAt: at(time) }));

/** Every scheduled appointment of tomorrow, by whether it is flagged. */
const flags = async () =>
  (
    await suite.fx.admin`select attention_reason from app.appointments
      where clinic_id = ${c.id} and status = 'scheduled'`
  ).map((r) => r.attention_reason);

describe("two people book at once", () => {
  it("the same slot: one wins", async () => {
    const all = await Promise.all([1, 2, 3, 4].map(() => tryBook(c)));
    expect(codes(all)).toEqual([201, 409, 409, 409]);
    expect(all.filter((r) => r.json().code === "slot_unavailable")).toHaveLength(3);
    await kit.assertConsistent(c);
  });

  it("the same request twice: one appointment, both answered", async () => {
    const body = { id: newId(), patientId: await patient(c), doctorId: drA, startsAt: at("10:00") };
    const send = () => call(c, "POST", "/appointments", body);
    expect(codes(await Promise.all([send(), send()]))).toEqual([200, 201]);
  });

  it("overlapping times, while the slot length changes", async () => {
    const { version } = (await call(c, "GET", `/doctors/${drA}`)).json();
    const [profile, ...booked] = await Promise.all([
      patch(c, `/doctors/${drA}`, { expectedVersion: version, slotMinutes: 10 }, "owner"),
      ...["10:00", "10:10", "10:15", "10:20", "10:30"].map((t) => tryBook(c, { startsAt: at(t) })),
    ]);
    expect(profile?.statusCode).toBe(200);
    expectOnly(booked, [201, 409]);
    await kit.assertConsistent(c);
  });

  it("two appointments change places at the same time: no deadlock, no overlap", async () => {
    const [x, y] = [
      await book(c),
      await book(c, { doctorId: doctorId(c, "drB"), startsAt: at("10:15") }),
    ];
    const all = await Promise.all([
      patch(c, `/appointments/${x.id}`, {
        expectedVersion: 1,
        doctorId: doctorId(c, "drB"),
        startsAt: at("10:30"),
      }),
      patch(c, `/appointments/${y.id}`, {
        expectedVersion: 1,
        doctorId: drA,
        startsAt: at("10:30"),
      }),
    ]);
    expectOnly(all, [200]);
    await kit.assertConsistent(c);
  });
});

describe("booking while the owner changes something: nobody is left without a flag", () => {
  const expectAllFlagged = async (change: Answer | undefined, booked: readonly Answer[]) => {
    expect([change?.json().code, (change?.statusCode ?? 500) < 300]).toEqual([undefined, true]);
    expectOnly(booked, [201, 409]);
    const all = await flags();
    expect(all).toHaveLength(booked.filter((r) => r.statusCode === 201).length);
    expect(all.filter((reason) => reason === null)).toEqual([]);
  };

  it("the weekly schedule", async () => {
    const { version } = (await call(c, "GET", `/doctors/${drA}`)).json();
    const [change, ...booked] = await Promise.all([
      patch(c, `/doctors/${drA}/schedule`, { expectedVersion: version, blocks: [] }, "owner"),
      ...bookings(),
    ]);
    await expectAllFlagged(change, booked);
  });

  it("a holiday", async () => {
    const holiday = { id: newId(), date: dayFromNow(1), kind: "closed" };
    const [change, ...booked] = await Promise.all([
      call(c, "POST", "/clinic/date-exceptions", holiday, "owner"),
      ...bookings(),
    ]);
    await expectAllFlagged(change, booked);
  });

  it("the doctor's deactivation", async () => {
    const [change, ...booked] = await Promise.all([
      call(c, "POST", `/doctors/${drA}/deactivate`, undefined, "owner"),
      ...bookings(),
    ]);
    await expectAllFlagged(change, booked);
  });

  it("deactivation from the admin CLI", async () => {
    const [, ...booked] = await Promise.all([
      suite.fx.platform.deactivateUser({ mobile: c.users.drA.mobile }),
      ...bookings(),
    ]);
    expectOnly(booked, [201, 409]);
    expect((await flags()).filter((reason) => reason === null)).toEqual([]);
  });

  it("the doctor is marked absent today", async () => {
    await suite.fx
      .admin`update app.clinic_hours set opens_at = '00:00', closes_at = '23:59' where clinic_id = ${c.id}`;
    await suite.fx
      .admin`update app.doctor_schedule_blocks set starts_at = '00:00', ends_at = '23:59' where clinic_id = ${c.id}`;
    const free = (await slots(c, "drA", 0)).slots.slice(-5); // none left in the last minutes of a day
    const [change, ...booked] = await Promise.all([
      call(c, "POST", `/doctors/${drA}/availability`, {
        status: "absent",
        expectedStatus: "available",
      }),
      ...free.map((startsAt) => tryBook(c, { startsAt })),
    ]);
    await expectAllFlagged(change, booked);
  });
});

describe("arrivals", () => {
  it("confirmed twice: one visit", async () => {
    const a = await bookToday(c);
    const all = await Promise.all([1, 2, 3].map(() => act(c, a, "arrive")));
    expect(codes(all)).toEqual([201, 409, 409]);
    await kit.assertConsistent(c);
  });

  it("confirmed, cancelled, missed and linked to a walk-in at once: one of them", async () => {
    const a = await bookToday(c, -1);
    const all = await Promise.all([
      act(c, a, "arrive"),
      act(c, a, "cancel"),
      act(c, a, "no-show"),
      kit.queue.create(c, {
        patientId: a.patientId,
        doctorId: drA,
        appointment: { id: a.id, expectedVersion: 1 },
      }),
    ]);
    expect(all.filter((r) => r.statusCode < 300)).toHaveLength(1);
    expectOnly(all, [200, 201, 409]);
    await kit.assertConsistent(c);
  });

  it("while the day closes: arrived, or noted as not arrived", async () => {
    const all = [await bookToday(c, 10), await bookToday(c, 20), await bookToday(c, 30)];
    const [closed, ...arrived] = await Promise.all([
      call(c, "POST", "/clinic-day/close", { id: newId() }),
      ...all.map((a) => act(c, a, "arrive")),
    ]);
    expect(closed?.statusCode).toBe(201);
    expectOnly(arrived, [201, 409]);
    const [row] = await suite.fx.admin`
      select jsonb_array_length(unresolved_snapshot -> 'appointments') as expected
      from app.clinic_day_closures where clinic_id = ${c.id}`;
    expect(row?.expected).toBe(arrived.filter((r) => r.statusCode === 409).length);
  });

  it("undone while the patient is put in a queue: one of them", async () => {
    const arrived = await done(c, await bookToday(c), "arrive");
    const visit = arrived.visit ?? { id: "", version: 0 };
    const all = await Promise.all([
      act(c, arrived, "correct"),
      act(c, arrived, "cancel"),
      kit.queue.act(c, visit, "add-to-queue", { doctorId: drA }),
    ]);
    expect(codes(all)).toEqual([200, 409, 409]);
    await kit.assertConsistent(c);
  });

  it("a cancelled visit comes back while its appointment is cancelled: one of them", async () => {
    const arrived = await done(c, await bookToday(c), "arrive");
    const visit = arrived.visit ?? { id: "", version: 0 };
    const cancelled = await kit.queue.done(c, visit, "cancel");
    const all = await Promise.all([
      act(c, arrived, "cancel"),
      kit.queue.act(c, cancelled, "correct", { to: "registered" }),
    ]);
    expectOnly(all, [200, 409]);
    await kit.assertConsistent(c);
  });

  it("completed and corrected at once: visit and appointment agree", async () => {
    const arrived = await done(c, await bookToday(c), "arrive");
    const visit = arrived.visit ?? { id: "", version: 0 };
    const waiting = await kit.queue.done(c, visit, "add-to-queue", { doctorId: drA });
    const started = await kit.queue.done(c, waiting, "start-consulting", {
      expectedConsultingVisitId: null,
    });
    const all = await Promise.all([
      kit.queue.act(c, started, "complete"),
      kit.queue.act(c, started, "correct", { to: "waiting" }),
      act(c, arrived, "cancel"),
    ]);
    expectOnly(all, [200, 409]);
    await kit.assertConsistent(c);
  });
});

it("a busy mix of everything never deadlocks", async () => {
  const today = await Promise.all([10, 20, 30, 40].map((minutes) => bookToday(c, minutes)));
  const queued = await Promise.all([1, 2, 3].map(() => kit.queue.queued(c)));
  const { version } = (await call(c, "GET", `/doctors/${drA}`)).json();
  const holiday = { id: newId(), date: dayFromNow(0), kind: "closed" };
  const all = await Promise.all([
    ...today.map((a) => act(c, a, "arrive")),
    ...today.map((a) => act(c, a, "cancel")),
    ...queued.map((v) =>
      kit.queue.act(c, v, "start-consulting", { expectedConsultingVisitId: null }),
    ),
    ...bookings(),
    call(c, "POST", `/doctors/${drA}/availability`, {
      status: "absent",
      expectedStatus: "available",
    }),
    call(c, "POST", "/clinic/date-exceptions", holiday, "owner"),
    patch(c, `/doctors/${drA}/schedule`, { expectedVersion: version, blocks: [] }, "owner"),
    call(c, "POST", `/doctors/${drA}/deactivate`, undefined, "owner"),
  ]);
  expectOnly(all, [200, 201, 409]);
  await kit.assertConsistent(c);
});
