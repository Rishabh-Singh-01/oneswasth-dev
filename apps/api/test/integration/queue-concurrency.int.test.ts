import { newId, type QueueVisit } from "@oneswasth/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { type QueueClinic, queueKit } from "./helpers/queue-kit";
import { useApiSuite } from "./helpers/suite";

const suite = useApiSuite();
const kit = queueKit(suite);
const { act, board, call, create, done, doctorId, patient, queued, queueOf } = kit;

let c: QueueClinic;
beforeEach(async () => {
  c = await kit.seedClinic();
});

const codes = (all: { statusCode: number }[]) => all.map((r) => r.statusCode).sort();
/** Nothing may end in a deadlock (500), a lock timeout (503) or any other surprise. */
const expectOnly = (all: { statusCode: number }[], allowed: number[]) =>
  expect(codes(all).filter((s) => !allowed.includes(s))).toEqual([]);

describe("two people at once", () => {
  it("start different patients: one wins, the other's screen is stale", async () => {
    const [x, y] = [await queued(c), await queued(c)];
    const body = { expectedConsultingVisitId: null };
    const all = await Promise.all([
      act(c, x, "start-consulting", body),
      act(c, y, "start-consulting", body, "drA"),
    ]);
    expect(codes(all)).toEqual([200, 409]);
    const queue = await queueOf(c, "drA");
    expect([queue.waiting.length, queue.completedCount]).toEqual([1, 0]);
    await kit.assertConsistent(c);
  });

  it("start the same patient: only one start is recorded", async () => {
    const x = await queued(c);
    const body = { expectedConsultingVisitId: null };
    const all = await Promise.all([1, 2, 3].map(() => act(c, x, "start-consulting", body)));
    expect(codes(all)).toEqual([200, 409, 409]);
    await kit.assertConsistent(c);
  });

  it("move the same patient up: it moves once", async () => {
    const [x, y, z] = [await queued(c), await queued(c), await queued(c)];
    const body = { direction: "up", swapWithVisitId: y.id };
    const all = await Promise.all([1, 2, 3].map(() => act(c, z, "move", body)));
    expect(codes(all)).toEqual([200, 409, 409]);
    expect((await queueOf(c, "drA")).waiting.map((v) => v.id)).toEqual([x.id, z.id, y.id]);
    await kit.assertConsistent(c);
  });

  it("reassign in both directions while others are added: no deadlock, nobody lost", async () => {
    const toB = await Promise.all([1, 2, 3].map(() => queued(c, "drA")));
    const toA = await Promise.all([1, 2, 3].map(() => queued(c, "drB")));
    const newcomers = await Promise.all([1, 2, 3, 4].map(() => patient(c)));
    const all = await Promise.all([
      ...toB.map((v) => act(c, v, "reassign", { doctorId: doctorId(c, "drB") })),
      ...toA.map((v) => act(c, v, "reassign", { doctorId: doctorId(c, "drA") })),
      ...newcomers.map((patientId, i) =>
        create(c, { patientId, doctorId: doctorId(c, i % 2 ? "drA" : "drB") }),
      ),
    ]);
    expectOnly(all, [200, 201]);
    const { doctors } = await board(c);
    expect(doctors.map((d) => d.waiting.length)).toEqual([5, 5]);
    await kit.assertConsistent(c);
  });

  it("add the same patient to two queues: one visit", async () => {
    const patientId = await patient(c);
    const all = await Promise.all(
      (["drA", "drB"] as const).map((d) => create(c, { patientId, doctorId: doctorId(c, d) })),
    );
    expect(codes(all)).toEqual([201, 409]);
    await kit.assertConsistent(c);
  });

  it("send the same create twice: one visit, both answered", async () => {
    const body = { id: newId(), patientId: await patient(c), doctorId: doctorId(c, "drA") };
    expect(codes(await Promise.all([create(c, body), create(c, body)]))).toEqual([200, 201]);
    expect((await queueOf(c, "drA")).waiting).toHaveLength(1);
  });

  it("add while the day closes: whoever is in was noted as open, whoever is not was refused", async () => {
    const patients = await Promise.all([1, 2, 3, 4].map(() => patient(c)));
    const [closed, ...added] = await Promise.all([
      call(c, "POST", "/clinic-day/close", { id: newId() }),
      ...patients.map((patientId) => create(c, { patientId, doctorId: doctorId(c, "drA") })),
    ]);
    expect(closed?.statusCode).toBe(201);
    expectOnly(added, [201, 409]);
    const [row] = await suite.fx.admin`
      select jsonb_array_length(unresolved_snapshot -> 'waiting') as waiting
      from app.clinic_day_closures where clinic_id = ${c.id}`;
    expect(row?.waiting).toBe(added.filter((r) => r.statusCode === 201).length);
  });

  it("add while the doctor is marked absent: never added after the change", async () => {
    const patients = await Promise.all([1, 2, 3, 4].map(() => patient(c)));
    const url = `/doctors/${doctorId(c, "drA")}/availability`;
    const [absent, ...added] = await Promise.all([
      call(c, "POST", url, { status: "absent", expectedStatus: "available" }),
      ...patients.map((patientId) => create(c, { patientId, doctorId: doctorId(c, "drA") })),
    ]);
    expect(absent?.statusCode).toBe(200);
    expectOnly(added, [201, 409]);
    const accepted = added.filter((r) => r.statusCode === 201).length;
    expect((await queueOf(c, "drA")).waiting).toHaveLength(accepted);
  });

  it("complete and correct the same visit: one of them", async () => {
    const x = await done(c, await queued(c), "start-consulting", {
      expectedConsultingVisitId: null,
    });
    const all = await Promise.all([
      act(c, x, "complete"),
      act(c, x, "correct", { to: "waiting" }),
      act(c, x, "correct", { to: "cancelled" }),
    ]);
    expect(codes(all)).toEqual([200, 409, 409]);
    await kit.assertConsistent(c);
  });
});

describe("a busy mix", () => {
  it("stays consistent whatever wins", async () => {
    const visits: QueueVisit[] = [];
    for (let i = 0; i < 8; i++) {
      visits.push(await queued(c, i % 2 ? "drA" : "drB"));
    }
    const all = await Promise.all(
      visits.flatMap((v, i) => [
        act(c, v, "start-consulting", { expectedConsultingVisitId: null }),
        act(c, v, "reassign", { doctorId: doctorId(c, i % 2 ? "drB" : "drA") }),
        act(c, v, "move", { direction: "down", swapWithVisitId: visits[(i + 2) % 8]?.id }),
        act(c, v, "cancel"),
      ]),
    );
    expectOnly(all, [200, 409]);
    await kit.assertConsistent(c);
  });
});
