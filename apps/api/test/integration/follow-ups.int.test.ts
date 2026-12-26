import { type FollowUp, type FollowUpListResponse, newId } from "@oneswasth/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { followUpKit } from "./helpers/follow-up-kit";
import { problem, type QueueClinic } from "./helpers/queue-kit";
import { useApiSuite } from "./helpers/suite";

const suite = useApiSuite();
const kit = followUpKit(suite);
const { act, create, edit, get, overdue, ref, tryCreate } = kit;
const { at, book, bookToday, dayFromNow, tryBook } = kit.appointments;
const { queue } = kit.appointments;
const { call, doctorId, done, patient } = queue;

let c: QueueClinic;
beforeEach(async () => {
  c = await kit.appointments.seedClinic();
});

const START = { expectedConsultingVisitId: null };
const stateOf = async (id: string) => {
  const f = await get(c, id);
  return [f.status, f.completedByVisit, f.resultingVisit?.status];
};

describe("creating", () => {
  it("is active, with what was sent, and books nothing", async () => {
    const visit = await queue.queued(c);
    const f = await create(c, {
      patientId: visit.patient.id,
      sourceVisitId: visit.id,
      assignedDoctorId: doctorId(c, "drA"),
      dueDate: dayFromNow(7),
      instructions: "Bring the sugar report",
      reminderChannel: "whatsapp",
    });
    expect(f).toMatchObject({
      status: "active",
      dueState: "upcoming",
      instructions: "Bring the sugar report",
      reminderChannel: "whatsapp",
      assignedDoctorName: "User drA",
      sourceVisit: { id: visit.id, visitNumber: visit.visitNumber },
      version: 1,
    });
    expect(f.resultingVisit).toBeUndefined();
    const [n] = await suite.fx.admin`select count(*)::int as n from app.appointments
      where clinic_id = ${c.id}`;
    expect(n?.n).toBe(0);
  });

  it("a retry answers with the same one; the id cannot serve another patient", async () => {
    const body = { id: newId(), patientId: await patient(c) };
    expect((await tryCreate(c, body)).statusCode).toBe(201);
    expect((await tryCreate(c, body)).statusCode).toBe(200);
    const other = await tryCreate(c, { ...body, patientId: await patient(c) });
    expect(problem(other)).toEqual([400, "validation_failed"]);
  });

  it("is due from today to two years ahead", async () => {
    const on = async (days: number) =>
      (await tryCreate(c, { dueDate: dayFromNow(days) })).statusCode;
    expect([await on(-1), await on(0), await on(730), await on(731)]).toEqual([400, 201, 201, 400]);
  });

  it("only in a visit of the same patient, and for a doctor who works here", async () => {
    const visit = await queue.queued(c);
    expect(problem(await tryCreate(c, { sourceVisitId: visit.id }))).toEqual([
      400,
      "validation_failed",
    ]);
    const owner = c.users.owner.membershipIds[0] as string;
    expect(problem(await tryCreate(c, { assignedDoctorId: owner }))).toEqual([404, "not_found"]);
    await call(c, "POST", `/doctors/${doctorId(c, "drB")}/deactivate`, undefined, "owner");
    expect(problem(await tryCreate(c, { assignedDoctorId: doctorId(c, "drB") }))).toEqual([
      409,
      "doctor_unavailable",
    ]);
  });
});

describe("the visit it leads to", () => {
  /** The patient comes for the follow-up and the visit goes all the way. */
  async function comeFor(f: FollowUp) {
    const res = await queue.create(c, {
      patientId: f.patient.id,
      doctorId: doctorId(c, "drA"),
      followUps: [ref(f)],
    });
    expect(res.statusCode).toBe(201);
    return res.json();
  }

  it("completes it when the visit completes; correcting the visit brings it back", async () => {
    const f = await create(c);
    const waiting = await comeFor(f);
    expect(await stateOf(f.id)).toEqual(["active", false, "waiting"]);
    const consulting = await done(c, waiting, "start-consulting", START);
    expect(await stateOf(f.id)).toEqual(["active", false, "consulting"]);
    const completed = await done(c, consulting, "complete");
    expect(await stateOf(f.id)).toEqual(["completed", true, "completed"]);

    const { version } = await get(c, f.id);
    expect(problem(await act(c, { id: f.id, version }, "reopen"))).toEqual([
      409,
      "invalid_transition",
    ]);
    await done(c, completed, "correct", { to: "consulting" });
    expect(await stateOf(f.id)).toEqual(["active", false, "consulting"]);
    await kit.assertConsistent(c);
  });

  it("also completes it when the next consultation completes the visit", async () => {
    const f = await create(c);
    const visit = await done(c, await comeFor(f), "start-consulting", START);
    await done(c, await queue.queued(c), "start-consulting", {
      expectedConsultingVisitId: visit.id,
    });
    expect(await stateOf(f.id)).toEqual(["completed", true, "completed"]);
  });

  it("leaves a follow-up alone that nobody named", async () => {
    const f = await create(c);
    const res = await queue.create(c, { patientId: f.patient.id, doctorId: doctorId(c, "drA") });
    await done(c, await done(c, res.json(), "start-consulting", START), "complete");
    expect(await stateOf(f.id)).toEqual(["active", false, undefined]);
  });

  it("answers several at once, and can be named when the patient joins the queue", async () => {
    const f = await create(c);
    const second = await create(c, { patientId: f.patient.id, dueDate: dayFromNow(3) });
    const arrived = await queue.create(c, { patientId: f.patient.id, addToQueue: false });
    const visit = await done(c, arrived.json(), "add-to-queue", {
      doctorId: doctorId(c, "drA"),
      followUps: [ref(f), ref(second)],
    });
    await done(c, await done(c, visit, "start-consulting", START), "complete");
    expect([await stateOf(f.id), await stateOf(second.id)]).toEqual([
      ["completed", true, "completed"],
      ["completed", true, "completed"],
    ]);
  });

  it("a cancelled visit frees it for the next one", async () => {
    const f = await create(c);
    await done(c, await comeFor(f), "cancel");
    const freed = await get(c, f.id);
    expect([freed.status, freed.resultingVisit]).toEqual(["active", undefined]);
    await comeFor(freed);
    expect(await stateOf(f.id)).toEqual(["active", false, "waiting"]);
  });

  it("one reopened by hand can be used again although its old visit is over", async () => {
    const f = await create(c);
    const visit = await done(c, await comeFor(f), "start-consulting", START);
    const byHand = await act(c, await get(c, f.id), "complete");
    await done(c, visit, "complete");
    const reopened = (await act(c, byHand.json(), "reopen")).json();
    expect([reopened.status, reopened.resultingVisit]).toEqual(["active", undefined]);
    await comeFor(reopened);
    expect(await stateOf(f.id)).toEqual(["active", false, "waiting"]);
  });

  it("refuses another patient's, a changed or a closed one, and then creates no visit", async () => {
    const f = await create(c);
    const visitFor = (patientId: string, followUp: FollowUp) =>
      queue.create(c, { patientId, doctorId: doctorId(c, "drA"), followUps: [ref(followUp)] });
    expect(problem(await visitFor(await patient(c), f))).toEqual([400, "validation_failed"]);
    const stale = await visitFor(f.patient.id, { ...f, version: 9 });
    expect(problem(stale)).toEqual([409, "stale_version"]);
    const cancelled = (await act(c, f, "cancel")).json();
    expect(problem(await visitFor(f.patient.id, cancelled))).toEqual([409, "invalid_transition"]);
    const visits = await suite.fx.admin`select 1 from app.visits where clinic_id = ${c.id}`;
    expect(visits).toHaveLength(0);
  });
});

describe("an appointment booked from it", () => {
  it("shows on it, and the arrival ties the visit without asking", async () => {
    const f = await create(c);
    const today = await bookToday(c, 60, { patientId: f.patient.id });
    // As booked from the follow-up; today may have no free slot left when the suite runs.
    await suite.fx.admin`update app.follow_ups set appointment_id = ${today.id} where id = ${f.id}`;
    expect((await get(c, f.id)).appointment).toMatchObject({ id: today.id, status: "scheduled" });
    const visitId = newId();
    await call(c, "POST", `/appointments/${today.id}/arrive`, { expectedVersion: 1, visitId });
    expect((await get(c, f.id)).resultingVisit).toMatchObject({ id: visitId });
    const visit = await done(c, { id: visitId, version: 1 }, "add-to-queue", {
      doctorId: doctorId(c, "drA"),
    });
    await done(c, await done(c, visit, "start-consulting", START), "complete");
    expect(await stateOf(f.id)).toEqual(["completed", true, "completed"]);
    await kit.assertConsistent(c);
  });

  it("is one at a time; a cancelled one can be replaced", async () => {
    const f = await create(c);
    const bookFor = (followUp: FollowUp, time: string) =>
      call(c, "POST", "/appointments", {
        id: newId(),
        patientId: f.patient.id,
        doctorId: doctorId(c, "drA"),
        startsAt: at(time),
        followUp: ref(followUp),
      });
    const first = await bookFor(f, "09:00");
    expect(first.statusCode).toBe(201);
    const booked = await get(c, f.id);
    expect(booked.appointment.id).toBe(first.json().id);
    expect(problem(await bookFor(f, "09:15"))).toEqual([409, "stale_version"]);
    expect(problem(await bookFor(booked, "09:15"))).toEqual([409, "invalid_transition"]);
    await kit.appointments.done(c, first.json(), "cancel");
    expect((await get(c, f.id)).appointment).toBeUndefined();
    expect((await bookFor(booked, "09:15")).statusCode).toBe(201);
  });

  it("must be for the same patient, and a refused link books nothing", async () => {
    const f = await create(c);
    const res = await tryBook(c, { followUp: ref(f) } as object);
    expect(problem(res)).toEqual([400, "validation_failed"]);
    expect((await book(c)).startsAt).toBe(at("10:00")); // the slot is still free
  });
});

describe("editing and closing", () => {
  it("changes an active one; a past due date may stay, a new one may not be past", async () => {
    const f = await create(c, { instructions: "Old" });
    await overdue(f.id, 3);
    const edited = await edit(c, f, {
      instructions: null,
      reminderChannel: "phone",
      assignedDoctorId: doctorId(c, "drB"),
    });
    expect(edited.json()).toMatchObject({
      dueDate: dayFromNow(-3),
      dueState: "overdue",
      reminderChannel: "phone",
      assignedDoctorName: "User drB",
      version: 2,
    });
    expect(edited.json().instructions).toBeUndefined();
    const past = await edit(c, edited.json(), { dueDate: dayFromNow(-1) });
    expect(problem(past)).toEqual([400, "validation_failed"]);
    const same = await edit(c, edited.json(), { dueDate: dayFromNow(-3) });
    expect(same.json().version).toBe(2); // nothing differs, nothing is written
    expect(problem(await edit(c, f, { dueDate: dayFromNow(1) }))).toEqual([409, "stale_version"]);
  });

  it("every doctor may close and reopen it by hand; a closed one cannot be edited", async () => {
    const f = await create(c, { assignedDoctorId: doctorId(c, "drA") });
    const completed = (await act(c, f, "complete", {}, "drB")).json();
    expect(completed).toMatchObject({ status: "completed", completedByVisit: false });
    expect(problem(await act(c, completed, "cancel"))).toEqual([409, "invalid_transition"]);
    expect(problem(await edit(c, completed, { reminderChannel: "sms" }))).toEqual([
      409,
      "invalid_transition",
    ]);
    const active = (await act(c, completed, "reopen", {}, "drB")).json();
    expect([active.status, active.completedAt]).toEqual(["active", undefined]);
    const cancelled = (await act(c, active, "cancel", { reason: "Moved away" })).json();
    expect(cancelled).toMatchObject({ status: "cancelled", cancelReason: "Moved away" });
    const { events } = await get(c, f.id);
    expect(events.map((e: { toStatus: string }) => e.toStatus)).toEqual([
      "active",
      "completed",
      "active",
      "cancelled",
    ]);
  });
});

describe("phone calls", () => {
  it("are kept in the history and change nothing else; a retry is logged once", async () => {
    const f = await create(c, { reminderChannel: "phone" });
    const log = (outcome: string, id = newId()) =>
      call(c, "POST", `/follow-ups/${f.id}/calls`, { id, outcome });
    const id = newId();
    await log("no_answer", id);
    await log("no_answer", id);
    const last = (await log("reached")).json();
    expect(last).toMatchObject({ status: "active", version: 1, lastCall: { outcome: "reached" } });
    const calls = (await get(c, f.id)).events.filter((e: { kind: string }) => e.kind === "call");
    expect(calls.map((e: { callOutcome: string }) => e.callOutcome)).toEqual([
      "no_answer",
      "reached",
    ]);
  });

  it("only for an active one with a phone reminder", async () => {
    const log = (f: FollowUp) =>
      call(c, "POST", `/follow-ups/${f.id}/calls`, { id: newId(), outcome: "reached" });
    expect(problem(await log(await create(c)))).toEqual([409, "invalid_transition"]);
    const f = await create(c, { reminderChannel: "phone" });
    await act(c, f, "cancel");
    expect(problem(await log(f))).toEqual([409, "invalid_transition"]);
  });
});

describe("lists", () => {
  const list = async (query = "", who: "reception" | "drA" | "drB" = "reception") => {
    const res = await call(c, "GET", `/follow-ups${query}`, undefined, who);
    expect(res.statusCode).toBe(200);
    return res.json() as FollowUpListResponse;
  };
  const idsOf = (r: { items: { id: string }[] }) => r.items.map((f) => f.id);

  it("reception sees the clinic's by tab and doctor, a doctor only their own", async () => {
    const mine = { assignedDoctorId: doctorId(c, "drA") };
    const late = await create(c, { ...mine, reminderChannel: "phone" });
    await overdue(late.id, 2);
    const today = await create(c);
    const soon = await create(c, { ...mine, dueDate: dayFromNow(7) });
    const later = await create(c, { dueDate: dayFromNow(8) });
    const closed = await create(c, mine);
    await act(c, closed, "complete");

    const due = await list();
    expect(idsOf(due)).toEqual([late.id, today.id]);
    expect(due.counts).toEqual({
      overdue: 1,
      dueToday: 1,
      upcoming: 2,
      nextSevenDays: 1,
      callsToMake: 1,
    });
    expect(idsOf(await list("?view=upcoming"))).toEqual([soon.id, later.id]);
    expect(idsOf(await list("?view=completed"))).toEqual([closed.id]);
    expect(idsOf(await list("?doctorId=unassigned"))).toEqual([today.id]);
    expect(idsOf(await list(`?doctorId=${doctorId(c, "drA")}`))).toEqual([late.id]);
    expect(idsOf(await list("/mine", "drA"))).toEqual([late.id]);
    expect(idsOf(await list("/mine", "drB"))).toEqual([]);
    const countFor = async (who: "reception" | "drA" | "drB") =>
      (await call(c, "GET", "/follow-ups/count", undefined, who)).json().due;
    expect([await countFor("reception"), await countFor("drA"), await countFor("drB")]).toEqual([
      2, 1, 0,
    ]);
  });

  it("page without losing or repeating one, in every tab and for one patient", async () => {
    const patientId = await patient(c);
    const made: string[] = [];
    for (const days of [2, 1, 1, 3, 2]) {
      made.push((await create(c, { patientId, dueDate: dayFromNow(days) })).id);
    }
    const collect = async (url: string) => {
      const ids: string[] = [];
      let cursor: string | undefined;
      do {
        const next = cursor ? `&cursor=${cursor}` : "";
        const page = (await call(c, "GET", `${url}limit=2${next}`)).json();
        ids.push(...idsOf(page));
        cursor = page.nextCursor;
      } while (cursor);
      return ids;
    };
    const upcoming = await collect("/follow-ups?view=upcoming&");
    expect([upcoming.length, new Set(upcoming)]).toEqual([5, new Set(made)]);
    for (const id of made.slice(0, 3)) {
      await act(c, { id, version: 1 }, "cancel");
    }
    expect(await collect("/follow-ups?view=cancelled&")).toEqual(made.slice(0, 3).reverse());
    const ofPatient = await collect(`/patients/${patientId}/follow-ups?`);
    expect(ofPatient.slice(0, 2)).toEqual([made[4], made[3]]); // active, by due date
    expect(new Set(ofPatient)).toEqual(new Set(made));
    expect(ofPatient).toHaveLength(5);
    const forged = Buffer.from(JSON.stringify({ k: "x", i: newId() })).toString("base64url");
    for (const url of ["/follow-ups?", "/follow-ups?view=completed&"]) {
      const res = await call(c, "GET", `${url}cursor=${forged}`);
      expect(problem(res)).toEqual([400, "validation_failed"]);
    }
  });

  it("the patient list, the visit history and the owner's warning know about them", async () => {
    const visit = await queue.queued(c);
    const patientId = visit.patient.id;
    const f = await create(c, {
      patientId,
      sourceVisitId: visit.id,
      assignedDoctorId: doctorId(c, "drA"),
    });
    await create(c, { dueDate: dayFromNow(5) });
    const search = async (body: object) =>
      (await call(c, "POST", "/patients/search", body)).json().items;
    const next = { id: f.id, dueDate: dayFromNow(0), dueState: "due_today" };
    expect(await search({ followUpDue: true })).toMatchObject([{ id: patientId, followUp: next }]);
    expect(await search({})).toHaveLength(2);
    const history = (await call(c, "GET", `/patients/${patientId}/visits`)).json().items;
    expect(history).toMatchObject([
      { id: visit.id, followUp: next, documents: { prescriptions: 0 } },
    ]);
    const url = `/doctors/${doctorId(c, "drA")}/deactivation-impact`;
    expect((await call(c, "GET", url, undefined, "owner")).json().activeFollowUps).toBe(1);
  });
});

describe("audit", () => {
  it("records every change, and none of the text", async () => {
    const f = await create(c, { instructions: "SECRET-INSTRUCTIONS", reminderChannel: "phone" });
    const edited = (await edit(c, f, { instructions: "SECRET-CHANGED" })).json();
    await call(c, "POST", `/follow-ups/${f.id}/calls`, { id: newId(), outcome: "reached" });
    await act(c, edited, "cancel", { reason: "SECRET-REASON" });
    const rows = await suite.fx.admin`select action, before, after from app.audit_events
      where entity_id = ${f.id} order by id`;
    expect(rows.map((r) => r.action)).toEqual([
      "follow_up.created",
      "follow_up.updated",
      "follow_up.call_logged",
      "follow_up.cancelled",
    ]);
    expect(JSON.stringify(rows)).not.toContain("SECRET");
    const signals = await suite.fx.admin`select payload from realtime.messages
      where topic = ${`clinic:${c.id}`} and payload->>'entity' = 'follow_up'`;
    expect(signals.length).toBeGreaterThanOrEqual(4);
    expect(JSON.stringify(signals)).not.toContain("SECRET");
  });
});
