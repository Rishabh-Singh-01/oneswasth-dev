import { newId } from "@oneswasth/shared";
import { beforeEach, expect, it } from "vitest";
import { followUpKit } from "./helpers/follow-up-kit";
import type { QueueClinic } from "./helpers/queue-kit";
import { useApiSuite } from "./helpers/suite";

/**
 * Follow-up commands against each other and against the visits and appointments that change them.
 * After each race: no deadlock (it would be a 5xx), no lost link, everything in step.
 */
const suite = useApiSuite();
const kit = followUpKit(suite);
const { act, create, edit, get, ref } = kit;
const { at } = kit.appointments;
const { queue } = kit.appointments;
const { call, doctorId, done, patient } = queue;
const ROUNDS = [1, 2, 3, 4, 5];

let c: QueueClinic;
beforeEach(async () => {
  c = await kit.appointments.seedClinic();
});

const codes = (all: { statusCode: number }[]) => all.map((r) => r.statusCode).sort();
const comeFor = (f: { id: string; version: number; patient: { id: string } }) =>
  queue.create(c, { patientId: f.patient.id, addToQueue: false, followUps: [ref(f)] });
const bookFor = (f: Parameters<typeof comeFor>[0], time: string) =>
  call(c, "POST", "/appointments", {
    id: newId(),
    patientId: f.patient.id,
    doctorId: doctorId(c, "drA"),
    startsAt: at(time),
    followUp: ref(f),
  });

it("two visits claim one follow-up: one gets it, the other is not created", async () => {
  const f = await create(c);
  expect(codes(await Promise.all([comeFor(f), comeFor(f), comeFor(f)]))).toEqual([201, 409, 409]);
  const visits = await suite.fx.admin`select id from app.visits where clinic_id = ${c.id}`;
  expect(visits.map((v) => v.id)).toEqual([(await get(c, f.id)).resultingVisit.id]);
});

it.each(ROUNDS)("a visit completes while its follow-up is cancelled by hand (%i)", async () => {
  const f = await create(c);
  const arrived = await queue.create(c, {
    patientId: f.patient.id,
    doctorId: doctorId(c, "drA"),
    followUps: [ref(f)],
  });
  const visit = await done(c, arrived.json(), "start-consulting", {
    expectedConsultingVisitId: null,
  });
  const linked = await get(c, f.id);
  const [completed, cancelled] = await Promise.all([
    queue.act(c, visit, "complete"),
    act(c, linked, "cancel"),
  ]);
  expect(completed.statusCode).toBe(200); // the queue never waits for a follow-up's sake
  expect((await get(c, f.id)).status).toBe(
    cancelled.statusCode === 200 ? "cancelled" : "completed",
  );
  await kit.assertConsistent(c);
});

it.each(ROUNDS)(
  "booking, cancelling and editing one follow-up: exactly one wins (%i)",
  async () => {
    const f = await create(c);
    const all = await Promise.all([
      bookFor(f, "09:00"),
      act(c, f, "cancel"),
      edit(c, f, { reminderChannel: "sms" }),
      comeFor(f),
    ]);
    expect(all.filter((r) => r.statusCode < 300)).toHaveLength(1);
    expect(codes(all).slice(1)).toEqual([409, 409, 409]);
    await kit.assertConsistent(c);
  },
);

it("a busy moment: visits complete one after another while their follow-ups are worked on", async () => {
  const people = await Promise.all([1, 2, 3, 4, 5, 6].map(() => patient(c)));
  const followUps = await Promise.all(
    people.map((patientId) => create(c, { patientId, assignedDoctorId: doctorId(c, "drA") })),
  );
  const visits = await Promise.all(
    followUps.map(async (f, i) => {
      const res = await queue.create(c, {
        patientId: f.patient.id,
        doctorId: doctorId(c, i % 2 ? "drA" : "drB"),
        followUps: [ref(f)],
      });
      expect(res.statusCode).toBe(201);
      return res.json();
    }),
  );
  const linked = await Promise.all(followUps.map((f) => get(c, f.id)));
  const all = await Promise.all([
    ...visits.map((v) => queue.act(c, v, "start-consulting", { expectedConsultingVisitId: null })),
    ...visits.map((v) => queue.act(c, v, "cancel")),
    ...linked.map((f) => act(c, f, "complete")),
    ...linked.map((f) => edit(c, f, { assignedDoctorId: doctorId(c, "drB") })),
    call(c, "POST", `/doctors/${doctorId(c, "drB")}/deactivate`, undefined, "owner"),
  ]);
  expect(all.filter((r) => r.statusCode >= 500)).toEqual([]);
  await kit.assertConsistent(c);
});

it.each(ROUNDS)(
  "an open visit from yesterday is resolved while its follow-up changes (%i)",
  async () => {
    const f = await create(c);
    const arrived = await queue.create(c, {
      patientId: f.patient.id,
      doctorId: doctorId(c, "drA"),
      followUps: [ref(f)],
    });
    const old = await done(c, arrived.json(), "start-consulting", {
      expectedConsultingVisitId: null,
    });
    await queue.nextDay(c);
    const second = await create(c, { patientId: f.patient.id });
    const linked = await get(c, f.id);
    const [created, ...rest] = await Promise.all([
      queue.create(c, {
        patientId: f.patient.id,
        doctorId: doctorId(c, "drA"),
        followUps: [ref(second)],
        resolveEarlier: { visitId: old.id, expectedVersion: old.version, to: "completed" },
      }),
      act(c, linked, "cancel"),
      edit(c, second, { reminderChannel: "sms" }),
    ]);
    expect([201, 409]).toContain(created?.statusCode);
    expect(rest.filter((r) => r.statusCode >= 500)).toEqual([]);
    await kit.assertConsistent(c);
  },
);
