import { newId, type QueueVisit } from "@oneswasth/shared";
import { beforeAll, describe, expect, it } from "vitest";
import { problem, type QueueClinic, queueKit } from "./helpers/queue-kit";
import { useApiSuite } from "./helpers/suite";

const suite = useApiSuite();
const kit = queueKit(suite);
const { act, board, call, create, done, doctorId, patient, queued, queueOf } = kit;
const { admin } = suite.fx;

/** One clinic per topic, so the queues of one do not depend on another. */
const clinics = {} as Record<
  "create" | "progress" | "order" | "correct" | "availability" | "earlier" | "staff",
  QueueClinic
>;
beforeAll(async () => {
  const names = [
    "create",
    "progress",
    "order",
    "correct",
    "availability",
    "earlier",
    "staff",
  ] as const;
  await Promise.all(
    names.map(async (n) => {
      clinics[n] = await kit.seedClinic();
    }),
  );
});

const auditsOf = (id: string) =>
  admin`select action, before, after from app.audit_events where entity_id = ${id} order by id`;
const eventsOf = (id: string) =>
  admin`select from_status, to_status, is_correction, is_auto, corrects_event_id, cause_event_id, id
    from app.visit_status_events where visit_id = ${id} order by id`;
const start = (current: QueueVisit | null) => ({ expectedConsultingVisitId: current?.id ?? null });
const ids = (visits: { id: string }[]) => visits.map((v) => v.id);

describe("adding a patient", () => {
  it("creates and queues in one call, with number, history, audit and one signal", async () => {
    const c = clinics.create;
    const res = await create(c, {
      patientId: await patient(c),
      doctorId: doctorId(c, "drA"),
      reason: "Fever since Monday",
    });
    expect(res.statusCode).toBe(201);
    const visit = res.json();
    expect(visit).toMatchObject({
      visitNumber: 1001,
      status: "waiting",
      type: "walk_in",
      doctorId: doctorId(c, "drA"),
      doctorName: "User drA",
      reason: "Fever since Monday",
      version: 1,
    });
    expect((await eventsOf(visit.id)).map((e) => e.to_status)).toEqual(["registered", "waiting"]);
    const audits = await auditsOf(visit.id);
    expect(audits.map((a) => a.action)).toEqual(["visit.registered", "visit.queued"]);
    expect(JSON.stringify(audits)).not.toContain("Fever");
    const signals =
      await admin`select payload from realtime.messages where topic = ${`clinic:${c.id}`}`;
    expect(signals).toHaveLength(1);
    expect(signals[0]?.payload).toMatchObject({ entity: "visit", entityId: visit.id });
    expect(JSON.stringify(signals)).not.toMatch(/Fever|Patient/);
  });

  it("a replay returns the visit and uses up no number", async () => {
    const c = clinics.create;
    const body = { id: newId(), patientId: await patient(c), doctorId: doctorId(c, "drA") };
    const [first, again] = [await create(c, body), await create(c, body)];
    expect([first.statusCode, again.statusCode]).toEqual([201, 200]);
    expect(again.json()).toEqual(first.json());
    expect(await auditsOf(body.id)).toHaveLength(2);
    expect((await queued(c)).visitNumber).toBe(first.json().visitNumber + 1);
    const other = await create(c, { ...body, patientId: await patient(c) });
    expect(problem(other)).toEqual([400, "validation_failed"]);
  });

  it("records an arrival without a doctor, then adds it to a queue", async () => {
    const c = clinics.create;
    const arrived = await create(c, { patientId: await patient(c), addToQueue: false });
    expect(arrived.json()).toMatchObject({ status: "registered" });
    expect(arrived.json().doctorId).toBeUndefined();
    expect(ids((await board(c)).arrived)).toContain(arrived.json().id);
    const visit = await done(c, arrived.json(), "add-to-queue", { doctorId: doctorId(c, "drB") });
    expect(visit).toMatchObject({ status: "waiting", doctorId: doctorId(c, "drB"), version: 2 });
    expect((await queueOf(c, "drB")).waiting.at(-1)?.id).toBe(visit.id);
    const twice = await act(c, visit, "add-to-queue", { doctorId: doctorId(c, "drB") });
    expect(problem(twice)).toEqual([409, "invalid_transition"]);
  });

  it("refuses a second open visit, also while the first is only registered", async () => {
    const c = clinics.create;
    const waiting = await queued(c);
    const again = { patientId: waiting.patient.id, doctorId: doctorId(c, "drB") };
    expect(problem(await create(c, again))).toEqual([409, "duplicate_active_visit"]);
    const patientId = await patient(c);
    await create(c, { patientId, addToQueue: false });
    expect(problem(await create(c, { patientId, addToQueue: false }))).toEqual([
      409,
      "duplicate_active_visit",
    ]);
  });

  it("allows a new visit the same day once the first has ended", async () => {
    const c = clinics.create;
    const first = await queued(c);
    await done(c, first, "cancel", { reason: "Had to leave" });
    const again = { patientId: first.patient.id, doctorId: doctorId(c, "drA") };
    expect((await create(c, again)).statusCode).toBe(201);
  });
});

describe("consultation", () => {
  it("starting the next patient completes the current one, linked in the history", async () => {
    const c = clinics.progress;
    const [one, two] = [await queued(c), await queued(c)];
    const first = await done(c, one, "start-consulting", start(null));
    expect(first).toMatchObject({ status: "consulting", version: 2 });
    const second = await done(c, two, "start-consulting", start(first), "drA");
    expect(second.replacedVisitId).toBe(one.id);
    const queue = await queueOf(c, "drA");
    expect([queue.consulting?.id, queue.completedCount]).toEqual([two.id, 1]);
    const auto = (await eventsOf(one.id)).at(-1);
    const cause = (await eventsOf(two.id)).at(-1);
    expect(auto).toMatchObject({
      to_status: "completed",
      is_auto: true,
      cause_event_id: cause?.id,
    });
    expect((await auditsOf(one.id)).at(-1)).toMatchObject({ action: "visit.completed" });

    // Both screens showed `one` in consultation: the late click must not complete `two`.
    const three = await queued(c);
    const late = await act(c, three, "start-consulting", start(first));
    expect(problem(late)).toEqual([409, "stale_version"]);
    await done(c, second, "complete", {}, "drA");
  });

  it("a doctor works on their own queue only; the queue of another doctor is unaffected", async () => {
    const c = clinics.progress;
    const [mine, theirs] = [await queued(c, "drA"), await queued(c, "drB")];
    expect(problem(await act(c, theirs, "start-consulting", start(null), "drA"))).toEqual([
      403,
      "forbidden",
    ]);
    const a = await done(c, mine, "start-consulting", start(null), "drA");
    const b = await done(c, theirs, "start-consulting", start(null), "drB");
    expect(problem(await act(c, b, "complete", {}, "drA"))).toEqual([403, "forbidden"]);
    expect((await queueOf(c, "drA")).consulting?.id).toBe(a.id);
    const own = (await call(c, "GET", "/queues/mine", undefined, "drA")).json();
    expect(own.queue).toMatchObject({ doctorId: doctorId(c, "drA"), consulting: { id: a.id } });
    expect(JSON.stringify(own)).not.toContain(b.id);
    expect(own.averageConsultMin).toBe(0);
    await done(c, a, "complete");
    await done(c, b, "complete");
  });

  it("refuses steps that do not fit the status, and an old version", async () => {
    const c = clinics.progress;
    const visit = await queued(c);
    expect(problem(await act(c, visit, "complete"))).toEqual([409, "invalid_transition"]);
    expect(problem(await act(c, { ...visit, version: 9 }, "cancel"))).toEqual([
      409,
      "stale_version",
    ]);
    const consulting = await done(c, visit, "start-consulting", start(null));
    expect(problem(await act(c, consulting, "cancel"))).toEqual([409, "invalid_transition"]);
    await done(c, consulting, "complete");
  });

  it("a cancel reason is stored, but not audited", async () => {
    const c = clinics.progress;
    const visit = await done(c, await queued(c), "cancel", { reason: "Went home" });
    expect(visit).toMatchObject({ status: "cancelled", cancelledFrom: "waiting" });
    expect(JSON.stringify(await auditsOf(visit.id))).not.toContain("Went home");
  });
});

describe("order", () => {
  it("moves up and down; a repeated call and a changed neighbour are stale", async () => {
    const c = clinics.order;
    const [x, y, z] = [await queued(c), await queued(c), await queued(c)];
    const up = { direction: "up", swapWithVisitId: y.id };
    expect((await done(c, z, "move", up)).version).toBe(z.version);
    expect(ids((await queueOf(c, "drA")).waiting)).toEqual([x.id, z.id, y.id]);
    expect(problem(await act(c, z, "move", up))).toEqual([409, "stale_version"]);
    expect(problem(await act(c, x, "move", { direction: "up", swapWithVisitId: z.id }))).toEqual([
      409,
      "stale_version",
    ]);
    await done(c, x, "move", { direction: "down", swapWithVisitId: z.id });
    expect(ids((await queueOf(c, "drA")).waiting)).toEqual([z.id, x.id, y.id]);
    const [event] = await admin`select kind, from_position, to_position from app.visit_queue_events
      where visit_id = ${x.id}`;
    expect(event).toEqual({ kind: "reorder", from_position: 1, to_position: 2 });
    expect((await auditsOf(x.id)).at(-1)).toMatchObject({ action: "visit.reordered" });
  });

  it("reassigns a waiting patient to the end of the other queue, keeping the waiting time", async () => {
    const c = clinics.order;
    const other = await queued(c, "drB");
    const visit = await queued(c, "drA");
    const moved = await done(c, visit, "reassign", { doctorId: doctorId(c, "drB") });
    expect(moved).toMatchObject({ doctorId: doctorId(c, "drB"), waitingAt: visit.waitingAt });
    expect(ids((await queueOf(c, "drB")).waiting)).toEqual([other.id, visit.id]);
    expect(problem(await act(c, moved, "reassign", { doctorId: doctorId(c, "drB") }))).toEqual([
      409,
      "invalid_transition",
    ]);
    const consulting = await done(c, other, "start-consulting", start(null));
    expect(problem(await act(c, consulting, "reassign", { doctorId: doctorId(c, "drA") }))).toEqual(
      [409, "invalid_transition"],
    );
  });
});

describe("corrections", () => {
  it("the wrong patient called in: back to the front, and the previous visit reopens", async () => {
    const c = clinics.correct;
    const [one, two, three] = [await queued(c), await queued(c), await queued(c)];
    const first = await done(c, one, "start-consulting", start(null));
    const wrong = await done(c, three, "start-consulting", start(first));
    const body = { to: "waiting", reopenVisitId: first.id };
    await done(c, wrong, "correct", body);
    const queue = await queueOf(c, "drA");
    expect(queue.consulting).toMatchObject({ id: one.id, consultingAt: first.consultingAt });
    expect(ids(queue.waiting)).toEqual([three.id, two.id]);
    expect(queue.waiting[0]?.waitingAt).toBe(three.waitingAt);
    const events = await eventsOf(one.id);
    expect(events.map((e) => e.to_status)).toEqual([
      "registered",
      "waiting",
      "consulting",
      "completed",
      "consulting",
    ]);
    expect(events.at(-1)).toMatchObject({
      is_correction: true,
      corrects_event_id: events.at(-2)?.id,
    });
  });

  it("does not reopen a previous visit that changed since", async () => {
    const c = clinics.correct;
    const { consulting, waiting } = await queueOf(c, "drA");
    const current = consulting as QueueVisit;
    const next = await done(c, waiting[0] as QueueVisit, "start-consulting", start(current));
    const [row] = await admin`select version from app.visits where id = ${current.id}`;
    await done(c, { id: current.id, version: row?.version }, "correct", { to: "cancelled" });
    const undo = await act(c, next, "correct", { to: "waiting", reopenVisitId: current.id });
    expect(problem(undo)).toEqual([409, "stale_version"]);
    await done(c, next, "complete");
  });

  it("completed goes back to consulting only while the doctor is free", async () => {
    const c = clinics.correct;
    const [x, y] = [await queued(c, "drB"), await queued(c, "drB")];
    const a = await done(c, x, "start-consulting", start(null));
    const b = await done(c, y, "start-consulting", start(a));
    const ended = (await board(c)).finished.find((v) => v.id === a.id) as QueueVisit;
    expect(problem(await act(c, ended, "correct", { to: "consulting" }))).toEqual([
      409,
      "invalid_transition",
    ]);
    await done(c, b, "complete");
    expect(await done(c, ended, "correct", { to: "consulting" })).toMatchObject({
      status: "consulting",
    });
  });

  it("a cancelled visit comes back, unless the patient has a new one", async () => {
    const c = clinics.correct;
    const visit = await queued(c, "drB");
    const cancelled = await done(c, visit, "cancel");
    const back = await done(c, cancelled, "correct", { to: "waiting" });
    expect(back).toMatchObject({ status: "waiting", waitingAt: visit.waitingAt });
    const again = await done(c, back, "cancel");
    await create(c, { patientId: visit.patient.id, addToQueue: false });
    expect(problem(await act(c, again, "correct", { to: "waiting" }))).toEqual([
      409,
      "duplicate_active_visit",
    ]);
  });

  it("anything not on the list is refused", async () => {
    const c = clinics.correct;
    const visit = await queued(c, "drB");
    for (const to of ["completed", "consulting", "registered"]) {
      expect(problem(await act(c, visit, "correct", { to }))).toEqual([409, "invalid_transition"]);
    }
  });
});

describe("availability", () => {
  const set = (
    c: QueueClinic,
    who: "drA" | "drB",
    status: string,
    expectedStatus: string,
    as: "reception" | "drA" | "drB" = "reception",
  ) => call(c, "POST", `/doctors/${doctorId(c, who)}/availability`, { status, expectedStatus }, as);

  it("absent stops new patients and leaves the queue alone; delayed stops nothing", async () => {
    const c = clinics.availability;
    const [waiting, elsewhere] = [await queued(c, "drA"), await queued(c, "drB")];
    expect((await set(c, "drA", "absent", "available")).json()).toMatchObject({ status: "absent" });
    const body = { patientId: await patient(c), doctorId: doctorId(c, "drA") };
    expect(problem(await create(c, body))).toEqual([409, "doctor_unavailable"]);
    expect(problem(await act(c, elsewhere, "reassign", { doctorId: doctorId(c, "drA") }))).toEqual([
      409,
      "doctor_unavailable",
    ]);
    // Naming the doctor for an arrival is no assignment.
    expect((await create(c, { ...body, addToQueue: false })).statusCode).toBe(201);
    expect(ids((await queueOf(c, "drA")).waiting)).toEqual([waiting.id]);
    await done(c, waiting, "start-consulting", start(null));
    await set(c, "drA", "delayed", "absent", "drA");
    expect((await queued(c, "drA")).status).toBe("waiting");
  });

  it("is set by reception or the doctor themselves, and a stale screen is refused", async () => {
    const c = clinics.availability;
    expect(problem(await set(c, "drB", "absent", "available", "drA"))).toEqual([403, "forbidden"]);
    expect(problem(await set(c, "drB", "absent", "delayed"))).toEqual([409, "stale_version"]);
    expect((await set(c, "drB", "delayed", "available", "drB")).statusCode).toBe(200);
    const [audit] = await auditsOf(doctorId(c, "drB"));
    expect(audit).toMatchObject({
      action: "doctor.availability_changed",
      before: { status: "available" },
      after: { status: "delayed" },
    });
  });

  it("starts as available again the next day", async () => {
    const c = clinics.availability;
    await kit.nextDay(c);
    const { items } = (await call(c, "GET", "/doctor-availability", undefined, "owner")).json();
    expect(items).toHaveLength(2);
    expect(items.map((i: { status: string }) => i.status)).toEqual(["available", "available"]);
    expect((await set(c, "drB", "absent", "available")).statusCode).toBe(200);
  });
});

describe("visits left open on an earlier day", () => {
  it("are listed, block nothing of today, and end in the same step as the new visit", async () => {
    const c = clinics.earlier;
    const [inRoom, waiting, arrivedBody] = [await queued(c), await queued(c), await patient(c)];
    const consulting = await done(c, inRoom, "start-consulting", start(null));
    const arrived = (await create(c, { patientId: arrivedBody, addToQueue: false })).json();
    await kit.nextDay(c);
    const before = await board(c);
    expect(ids(before.earlier)).toEqual([inRoom.id, waiting.id, arrived.id]);
    expect(before.doctors.every((d) => !d.consulting && d.waiting.length === 0)).toBe(true);

    // Today's first patient does not touch yesterday's consultation.
    await done(c, await queued(c), "start-consulting", start(null));
    expect(ids((await board(c)).earlier)).toContain(inRoom.id);

    const again = { patientId: waiting.patient.id, doctorId: doctorId(c, "drA") };
    expect(problem(await create(c, again))).toEqual([409, "duplicate_active_visit"]);
    const resolveEarlier = { visitId: waiting.id, expectedVersion: 1, to: "completed" as const };
    expect((await create(c, { ...again, resolveEarlier })).statusCode).toBe(201);
    expect((await eventsOf(waiting.id)).at(-1)).toMatchObject({
      to_status: "completed",
      is_correction: true,
    });
    const late = await create(c, { ...again, resolveEarlier });
    expect(problem(late)).toEqual([409, "duplicate_active_visit"]);

    // An old arrival never blocks.
    const back = await create(c, { patientId: arrivedBody, doctorId: doctorId(c, "drB") });
    expect(back.statusCode).toBe(201);
    await done(c, consulting, "complete");
    await done(c, arrived, "cancel");
    expect((await board(c)).earlier).toEqual([]);
  });

  it("never go back into a queue", async () => {
    const c = clinics.earlier;
    const [x, y] = [await queued(c, "drB"), await queued(c, "drB")];
    const arrived = (await create(c, { patientId: await patient(c), addToQueue: false })).json();
    await kit.nextDay(c);
    const refused = [
      await act(c, x, "start-consulting", start(null)),
      await act(c, x, "move", { direction: "down", swapWithVisitId: y.id }),
      await act(c, x, "reassign", { doctorId: doctorId(c, "drA") }),
      await act(c, arrived, "add-to-queue", { doctorId: doctorId(c, "drA") }),
    ];
    for (const res of refused) {
      expect(problem(res)).toEqual([409, "invalid_transition"]);
    }
    expect(await done(c, x, "correct", { to: "completed" })).toMatchObject({ status: "completed" });
    const cancelled = await done(c, y, "cancel");
    expect(problem(await act(c, cancelled, "correct", { to: "waiting" }))).toEqual([
      409,
      "invalid_transition",
    ]);
  });
});

describe("a doctor who is deactivated", () => {
  it("shows the open visits first, keeps them on the board, and takes no new patient", async () => {
    const c = clinics.staff;
    const [x, y] = [await queued(c, "drB"), await queued(c, "drB")];
    await done(c, x, "start-consulting", start(null));
    const url = `/doctors/${doctorId(c, "drB")}`;
    const impact = await call(c, "GET", `${url}/deactivation-impact`, undefined, "owner");
    expect(impact.json()).toMatchObject({ waitingVisits: 1, consultingVisits: 1 });
    await call(c, "POST", `${url}/deactivate`, undefined, "owner");
    expect(await queueOf(c, "drB")).toMatchObject({ isActive: false, consulting: { id: x.id } });
    const body = { patientId: await patient(c), doctorId: doctorId(c, "drB") };
    expect(problem(await create(c, body))).toEqual([409, "doctor_unavailable"]);
    await done(c, y, "reassign", { doctorId: doctorId(c, "drA") });
    const current = (await queueOf(c, "drB")).consulting as QueueVisit;
    await done(c, current, "complete");
    expect((await board(c)).doctors.map((d) => d.doctorId)).toEqual([doctorId(c, "drA")]);
  });
});
