import { newId } from "@oneswasth/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { appointmentKit } from "./helpers/appointment-kit";
import { problem, type QueueClinic } from "./helpers/queue-kit";
import { useApiSuite } from "./helpers/suite";

const suite = useApiSuite();
const kit = appointmentKit(suite);
const { act, at, book, bookToday, dayFromNow, done, patch, row, slots, tryBook } = kit;
const { call, doctorId, patient } = kit.queue;

let c: QueueClinic;
beforeEach(async () => {
  c = await kit.seedClinic();
});

const START = { expectedConsultingVisitId: null };

describe("free slots", () => {
  it("are the doctor's schedule in clinic time, without what is booked", async () => {
    const all = await slots(c);
    expect([all.slotMinutes, all.slots.length, all.reason]).toEqual([15, 12, undefined]);
    expect([all.slots[0], all.slots.at(-1)]).toEqual([at("09:00"), at("11:45")]);
    await book(c);
    const left = (await slots(c)).slots;
    expect([left.length, left.includes(at("10:00"))]).toEqual([11, false]);
    expect((await slots(c, "drB")).slots).toHaveLength(12);
  });

  it("a booking of another length blocks every slot it touches", async () => {
    await book(c);
    await suite.fx
      .admin`update app.doctor_profiles set slot_minutes = 10 where clinic_id = ${c.id}`;
    const left = (await slots(c)).slots;
    expect([at("10:00"), at("10:10"), at("10:20")].map((t) => left.includes(t))).toEqual([
      false,
      false,
      true,
    ]);
    // Its own start is free, but it would run into the booking at 10:00.
    await suite.fx
      .admin`update app.doctor_profiles set slot_minutes = 25 where clinic_id = ${c.id}`;
    expect(problem(await tryBook(c, { startsAt: at("09:50") }))).toEqual([409, "slot_unavailable"]);
  });

  it("say why there are none", async () => {
    const reasonOn = async (days: number) => (await slots(c, "drA", days)).reason;
    const url = `/doctors/${doctorId(c, "drA")}/date-exceptions`;
    const holiday = { id: newId(), date: dayFromNow(2), kind: "closed" };
    await call(c, "POST", "/clinic/date-exceptions", holiday, "owner");
    await call(c, "POST", url, { id: newId(), date: dayFromNow(3), kind: "unavailable" }, "owner");
    expect([await reasonOn(2), await reasonOn(3)]).toEqual(["clinic_closed", "doctor_off"]);
    const free = (await slots(c)).slots;
    for (const startsAt of free) {
      await book(c, { startsAt });
    }
    expect(await reasonOn(1)).toBe("full");
  });

  it("only from today to 180 days ahead", async () => {
    const on = (days: number) =>
      call(c, "GET", `/doctors/${doctorId(c, "drA")}/slots?date=${dayFromNow(days)}`);
    expect(problem(await on(-1))).toEqual([400, "validation_failed"]);
    expect((await on(180)).statusCode).toBe(200);
    expect(problem(await on(181))).toEqual([400, "validation_failed"]);
  });
});

describe("booking", () => {
  it("creates a scheduled appointment, and nothing in any queue", async () => {
    const a = await book(c, { reason: "Back pain" });
    expect(a).toMatchObject({
      status: "scheduled",
      startsAt: at("10:00"),
      slotMinutes: 15,
      clinicDate: dayFromNow(1),
      doctorName: "User drA",
      reason: "Back pain",
      version: 1,
    });
    const visits = await suite.fx.admin`select 1 from app.visits where clinic_id = ${c.id}`;
    expect(visits).toHaveLength(0);
  });

  it("a retry answers with the same appointment; the id cannot serve another patient", async () => {
    const body = {
      id: newId(),
      patientId: await patient(c),
      doctorId: doctorId(c, "drA"),
      startsAt: at("10:00"),
    };
    const send = (over = {}) => call(c, "POST", "/appointments", { ...body, ...over });
    expect((await send()).statusCode).toBe(201);
    expect((await send()).statusCode).toBe(200);
    expect(problem(await send({ patientId: await patient(c) }))).toEqual([
      400,
      "validation_failed",
    ]);
  });

  it("only free slots: not a taken one, one between two, one outside the hours, or the past", async () => {
    await book(c);
    for (const startsAt of [
      at("10:00"),
      at("10:20"),
      at("12:00"),
      at("08:45"),
      at("10:00", -1),
      at("10:15").replace(":00.000Z", ":30.000Z"),
    ]) {
      expect(problem(await tryBook(c, { startsAt }))).toEqual([409, "slot_unavailable"]);
    }
    expect(problem(await tryBook(c, { startsAt: at("10:00", 181) }))).toEqual([
      400,
      "validation_failed",
    ]);
  });

  it("an absent or deactivated doctor cannot be booked; an absent one can for another day", async () => {
    const drA = doctorId(c, "drA");
    const soon = { startsAt: new Date(Date.now() + 5000).toISOString() };
    const absent = { status: "absent", expectedStatus: "available" };
    await call(c, "POST", `/doctors/${drA}/availability`, absent);
    expect(problem(await tryBook(c, soon))).toEqual([409, "doctor_unavailable"]);
    expect((await slots(c, "drA", 0)).slots).toEqual([]);
    await book(c);
    await call(c, "POST", `/doctors/${drA}/deactivate`, undefined, "owner");
    expect(problem(await tryBook(c, { startsAt: at("11:00") }))).toEqual([
      409,
      "doctor_unavailable",
    ]);
  });
});

describe("rescheduling", () => {
  it("moves to a free slot, also of another doctor, and frees the old one", async () => {
    const a = await book(c, { reason: "Cough" });
    const move = { expectedVersion: 1, startsAt: at("11:00", 2), doctorId: doctorId(c, "drB") };
    const res = await patch(c, `/appointments/${a.id}`, move);
    expect(res.json()).toMatchObject({
      startsAt: at("11:00", 2),
      clinicDate: dayFromNow(2),
      doctorName: "User drB",
      reason: "Cough",
      version: 2,
    });
    expect((await slots(c)).slots).toContain(at("10:00"));
    const [event] = await suite.fx.admin`select kind, from_doctor_id, to_doctor_id
      from app.appointment_events where appointment_id = ${a.id} order by id desc limit 1`;
    expect(event).toEqual({
      kind: "rescheduled",
      from_doctor_id: doctorId(c, "drA"),
      to_doctor_id: doctorId(c, "drB"),
    });
  });

  it("its own time is not in its way, somebody else's is", async () => {
    const a = await book(c);
    await book(c, { startsAt: at("10:45") });
    await suite.fx
      .admin`update app.doctor_profiles set slot_minutes = 30 where clinic_id = ${c.id}`;
    const to = (startsAt: string, expectedVersion = 1) =>
      patch(c, `/appointments/${a.id}`, { expectedVersion, startsAt });
    expect(problem(await to(at("10:30")))).toEqual([409, "slot_unavailable"]);
    await suite.fx.admin`update app.doctor_profiles set slot_minutes = 5 where clinic_id = ${c.id}`;
    expect((await to(at("10:05"))).statusCode).toBe(200);
    expect(problem(await to(at("11:00")))).toEqual([409, "stale_version"]);
  });

  it("a new reason needs no free slot; null clears it; the text is never audited", async () => {
    const a = await book(c, { reason: "Secret cough" });
    await suite.fx
      .admin`update app.doctor_schedule_blocks set retired_at = now() where clinic_id = ${c.id}`;
    const change = (expectedVersion: number, reason: string | null) =>
      patch(c, `/appointments/${a.id}`, { expectedVersion, reason });
    expect((await change(1, "Secret fever")).json().reason).toBe("Secret fever");
    const cleared = (await change(2, null)).json();
    expect([cleared.reason, cleared.version]).toEqual([undefined, 3]);
    await done(c, cleared, "cancel", { reason: "Secret trip" });
    const audits = await suite.fx.admin`select * from app.audit_events where clinic_id = ${c.id}`;
    expect(JSON.stringify(audits)).not.toMatch(/Secret|Patient \d/);
  });
});

describe("confirming an arrival", () => {
  it("creates one registered visit with the doctor and reason, in no queue", async () => {
    const a = await bookToday(c, 60, { reason: "Fever" });
    const body = { visitId: newId() };
    const res = await act(c, a, "arrive", body);
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      status: "arrived",
      visit: { id: body.visitId, status: "registered", version: 1 },
    });
    expect((await act(c, a, "arrive", body)).statusCode).toBe(200);
    const board = await kit.queue.board(c);
    expect(board.arrived).toMatchObject([
      { id: body.visitId, type: "appointment", reason: "Fever", doctorId: doctorId(c, "drA") },
    ]);
    expect(board.arrived[0]?.appointmentAt).toBe(res.json().startsAt);
    expect(board.doctors.flatMap((d) => d.waiting)).toEqual([]);
    await kit.assertConsistent(c);
  });

  it("only today, only once, and not while the day is closed", async () => {
    const tomorrow = await book(c);
    expect(problem(await act(c, tomorrow, "arrive"))).toEqual([409, "invalid_transition"]);
    const a = await bookToday(c);
    const arrived = await done(c, a, "arrive");
    expect(problem(await act(c, a, "arrive"))).toEqual([409, "duplicate_active_visit"]);
    expect(problem(await act(c, arrived, "arrive"))).toEqual([409, "duplicate_active_visit"]);
    const late = await bookToday(c, 90);
    await call(c, "POST", "/clinic-day/close", { id: newId() });
    expect(problem(await act(c, late, "arrive"))).toEqual([409, "clinic_day_closed"]);
  });

  it("an open visit from an earlier day has to end first", async () => {
    const visit = await kit.queue.queued(c);
    await kit.queue.nextDay(c);
    const a = await bookToday(c, 60, { patientId: visit.patient.id });
    expect(problem(await act(c, a, "arrive"))).toEqual([409, "duplicate_active_visit"]);
    const resolveEarlier = { visitId: visit.id, expectedVersion: 1, to: "completed" };
    expect((await done(c, a, "arrive", { resolveEarlier })).status).toBe("arrived");
    await kit.assertConsistent(c);
  });

  it("completes with its visit, by itself or by the next patient, and follows a correction", async () => {
    const queueUp = async () => {
      const arrived = await done(c, await bookToday(c, 30), "arrive");
      const visit = await kit.queue.done(
        c,
        arrived.visit ?? { id: "", version: 0 },
        "add-to-queue",
        {
          doctorId: doctorId(c, "drA"),
        },
      );
      return { id: arrived.id, visit };
    };
    const first = await queueUp();
    const started = await kit.queue.done(c, first.visit, "start-consulting", START, "drA");
    const completed = await kit.queue.done(c, started, "complete", {}, "drA");
    expect((await row(first.id))?.status).toBe("completed");
    const back = await kit.queue.done(c, completed, "correct", { to: "consulting" });
    expect((await row(first.id))?.status).toBe("arrived");

    await suite.fx
      .admin`update app.appointments set starts_at = starts_at - interval '1 hour' where id = ${first.id}`;
    const second = await queueUp();
    await kit.queue.done(c, second.visit, "start-consulting", {
      expectedConsultingVisitId: back.id,
    });
    expect((await row(first.id))?.status).toBe("completed");
    expect((await row(second.id))?.status).toBe("arrived");
    const events = await suite.fx.admin`select to_status, is_correction, cause_visit_id
      from app.appointment_events where appointment_id = ${first.id} order by id`;
    expect(events.map((e) => [e.to_status, e.is_correction])).toEqual([
      ["arrived", false],
      ["completed", false],
      ["arrived", true],
      ["completed", false],
    ]);
    expect(new Set(events.map((e) => e.cause_visit_id))).toEqual(new Set([first.visit.id]));
    await kit.assertConsistent(c);
  });
});

describe("undoing and cancelling", () => {
  it("an undone arrival cancels its visit and can be confirmed again", async () => {
    const arrived = await done(c, await bookToday(c), "arrive");
    const undone = await done(c, arrived, "correct");
    expect([undone.status, undone.arrivedAt, undone.visit]).toEqual([
      "scheduled",
      undefined,
      undefined,
    ]);
    const old = { id: arrived.visit?.id ?? "", version: 2 };
    expect(problem(await kit.queue.act(c, old, "correct", { to: "registered" }))).toEqual([
      409,
      "invalid_transition",
    ]);
    const again = await done(c, undone, "arrive");
    expect(again.visit?.id).not.toBe(old.id);
    await kit.assertConsistent(c);
  });

  it("a patient in a queue: the visit is cancelled first, then the appointment can be", async () => {
    const arrived = await done(c, await bookToday(c), "arrive");
    const visit = arrived.visit ?? { id: "", version: 0 };
    const waiting = await kit.queue.done(c, visit, "add-to-queue", {
      doctorId: doctorId(c, "drA"),
    });
    for (const action of ["cancel", "correct"] as const) {
      expect(problem(await act(c, arrived, action))).toEqual([409, "invalid_transition"]);
    }
    await kit.queue.done(c, waiting, "cancel");
    expect((await row(arrived.id))?.status).toBe("arrived");
    const cancelled = await done(c, arrived, "cancel");
    expect([cancelled.status, cancelled.cancelledFrom]).toEqual(["cancelled", "arrived"]);
    expect(problem(await act(c, cancelled, "correct"))).toEqual([409, "invalid_transition"]);
    await kit.assertConsistent(c);
  });

  it("cancelling an arrival cancels its registered visit too", async () => {
    const arrived = await done(c, await bookToday(c), "arrive");
    await done(c, arrived, "cancel", { reason: "Went home" });
    expect((await kit.queue.board(c)).arrived).toEqual([]);
    await kit.assertConsistent(c);
  });

  it("a cancellation can be undone while its time is free", async () => {
    const a = await done(c, await book(c), "cancel");
    const other = await book(c);
    expect(problem(await act(c, a, "correct"))).toEqual([409, "slot_unavailable"]);
    await done(c, other, "cancel");
    expect((await done(c, a, "correct")).status).toBe("scheduled");
  });

  it("a no-show only once the time has come, and it can be undone the same day", async () => {
    expect(problem(await act(c, await bookToday(c, 60), "no-show"))).toEqual([
      409,
      "invalid_transition",
    ]);
    const missed = await done(c, await bookToday(c, -1), "no-show");
    expect(missed.status).toBe("no_show");
    expect((await done(c, missed, "correct")).status).toBe("scheduled");
  });
});

describe("the walk-in check", () => {
  const walkIn = (patientId: string, body: object) =>
    kit.queue.create(c, { patientId, doctorId: doctorId(c, "drB"), ...body });

  it("links the visit, also to another doctor, and gives no other place in the queue", async () => {
    const first = await kit.queue.queued(c, "drB");
    const a = await bookToday(c, 60, { reason: "Rash" });
    const res = await walkIn(a.patientId, { appointment: { id: a.id, expectedVersion: 1 } });
    expect(res.json()).toMatchObject({ type: "appointment", status: "waiting", reason: "Rash" });
    expect((await row(a.id))?.status).toBe("arrived");
    const queue = await kit.queue.queueOf(c, "drB");
    expect(queue.waiting.map((v) => v.id)).toEqual([first.id, res.json().id]);
    await kit.assertConsistent(c);
  });

  it("refuses another patient's appointment, a changed one, and one of another day", async () => {
    const a = await bookToday(c);
    const refused = async (patientId: string, id: string, expectedVersion: number) =>
      problem(await walkIn(patientId, { appointment: { id, expectedVersion } }));
    expect(await refused(await patient(c), a.id, 1)).toEqual([400, "validation_failed"]);
    expect(await refused(a.patientId, a.id, 2)).toEqual([409, "stale_version"]);
    const later = await book(c, { patientId: a.patientId });
    expect(await refused(a.patientId, later.id, 1)).toEqual([409, "invalid_transition"]);
    const visits = await suite.fx.admin`select 1 from app.visits where clinic_id = ${c.id}`;
    expect(visits).toHaveLength(0);
  });

  it("without it the appointment stays scheduled", async () => {
    const a = await bookToday(c);
    expect((await walkIn(a.patientId, {})).json().type).toBe("walk_in");
    expect((await row(a.id))?.status).toBe("scheduled");
  });
});

describe("lists", () => {
  it("a day by time, with the visit; attention counts every day", async () => {
    const late = await bookToday(c, 90);
    const early = await bookToday(c, 30);
    const leftover = await bookToday(c, 20);
    await suite.fx.admin`update app.appointments
      set clinic_date = clinic_date - 1, starts_at = starts_at - interval '1 day' where id = ${leftover.id}`;
    await done(c, early, "arrive");
    const day = (await call(c, "GET", "/appointments")).json();
    expect(day.items.map((i: { id: string }) => i.id)).toEqual([early.id, late.id]);
    expect(day.items[0].visit.status).toBe("registered");
    expect([day.date, day.clinicDate, day.attentionCount]).toEqual([
      dayFromNow(0),
      dayFromNow(0),
      1,
    ]);
    const attention = (await call(c, "GET", "/appointments/attention")).json();
    expect(attention.items.map((i: { id: string }) => i.id)).toEqual([leftover.id]);
    const other = (await call(c, "GET", `/appointments?date=${dayFromNow(1)}`)).json();
    expect([other.date, other.items]).toEqual([dayFromNow(1), []]);
  });

  it("a doctor's own, paged, without anyone else's", async () => {
    const times = ["09:00", "09:15", "09:30"];
    const own = [];
    for (const time of times) {
      own.push((await book(c, { startsAt: at(time) })).id);
    }
    await book(c, { doctorId: doctorId(c, "drB") });
    const mine = async (query: string) =>
      (await call(c, "GET", `/appointments/mine?${query}`, undefined, "drA")).json();
    const first = await mine("when=upcoming&limit=2");
    const second = await mine(`when=upcoming&limit=2&cursor=${first.nextCursor}`);
    expect([...first.items, ...second.items].map((i) => i.id)).toEqual(own);
    expect([second.nextCursor, first.todayCount, first.upcomingCount]).toEqual([undefined, 0, 3]);

    await suite.fx.admin`update app.appointments
      set clinic_date = clinic_date - 9, starts_at = starts_at - interval '9 days' where clinic_id = ${c.id}`;
    const past = await mine("when=past&limit=2");
    const older = await mine(`when=past&limit=2&cursor=${past.nextCursor}`);
    expect([...past.items, ...older.items].map((i) => i.id)).toEqual([...own].reverse());
    const forged = Buffer.from(JSON.stringify({ k: "x", i: newId() })).toString("base64url");
    const bad = await call(c, "GET", `/appointments/mine?cursor=${forged}`, undefined, "drA");
    expect(problem(bad)).toEqual([400, "validation_failed"]);
  });
});

describe("what the queue, the closing and the deactivation show", () => {
  it("the doctor's appointments of the next 7 days, without earlier, later or cancelled ones", async () => {
    await bookToday(c, 60);
    await bookToday(c, -60);
    await bookToday(c, 7 * 1440 - 60);
    await bookToday(c, 7 * 1440 + 60);
    await bookToday(c, 60, { doctorId: doctorId(c, "drB") });
    await done(c, await book(c), "cancel");
    const url = `/doctors/${doctorId(c, "drA")}`;
    const detail = (await call(c, "GET", url, undefined, "owner")).json();
    expect(detail.appointmentsNext7Days).toBe(2);
  });

  it("expected patients on the board, the doctor's next one, and the ids in the closure", async () => {
    const next = await bookToday(c, 45);
    const later = await bookToday(c, 90);
    await bookToday(c, 60, { doctorId: doctorId(c, "drB") });
    const { expected } = await kit.queue.board(c);
    expect(expected).toHaveLength(3);
    expect(expected[0]).toMatchObject({ id: next.id, patientId: next.patientId, version: 1 });
    const mine = (await call(c, "GET", "/queues/mine", undefined, "drA")).json();
    expect(mine.nextAppointment.startsAt).toBe(expected[0]?.startsAt);
    const url = `/doctors/${doctorId(c, "drA")}/deactivation-impact`;
    const impact = (await call(c, "GET", url, undefined, "owner")).json();
    expect(impact.upcomingAppointments).toBe(2);

    await done(c, next, "arrive");
    await call(c, "POST", "/clinic-day/close", { id: newId() });
    const [closure] = await suite.fx.admin`select unresolved_snapshot -> 'appointments' as ids
      from app.clinic_day_closures where clinic_id = ${c.id}`;
    expect(closure?.ids).toHaveLength(2);
    expect(closure?.ids).toContain(later.id);
    expect((await row(later.id))?.status).toBe("scheduled");
  });
});
