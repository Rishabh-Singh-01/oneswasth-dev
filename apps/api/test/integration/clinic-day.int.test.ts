import { newId, type QueueVisit } from "@oneswasth/shared";
import { beforeAll, describe, expect, it } from "vitest";
import { problem, type QueueClinic, queueKit } from "./helpers/queue-kit";
import { useApiSuite } from "./helpers/suite";

const suite = useApiSuite();
const kit = queueKit(suite);
const { act, board, call, create, done, doctorId, patient, queueOf } = kit;

let c: QueueClinic;
beforeAll(async () => {
  c = await kit.seedClinic();
});

const DOCTORS = ["drA", "drB"] as const;
const WALK_INS = 40;

/** Reception calls in the first waiting patient of a doctor. */
async function next(who: (typeof DOCTORS)[number], as: "reception" | "drA" | "drB" = "reception") {
  const { consulting, waiting } = await queueOf(c, who);
  const first = waiting[0] as QueueVisit;
  const body = { expectedConsultingVisitId: consulting?.id ?? null };
  return done(c, first, "start-consulting", body, as);
}

const close = (id = newId()) => call(c, "POST", "/clinic-day/close", { id });

/** M2: one clinic day from the first walk-in to the morning after. */
describe("a clinic day with 2 doctors and 40 walk-ins", () => {
  it("runs: arrivals in bursts, consultations, moves, a doctor who leaves, corrections", async () => {
    for (let burst = 0; burst < WALK_INS / 4; burst++) {
      const patients = await Promise.all([1, 2, 3, 4].map(() => patient(c)));
      const added = await Promise.all(
        patients.map((patientId, i) =>
          create(c, { patientId, doctorId: doctorId(c, i % 2 ? "drA" : "drB") }),
        ),
      );
      expect(added.map((r) => r.statusCode)).toEqual([201, 201, 201, 201]);
      // Both rooms move on at the same time.
      await Promise.all([next("drA", "drA"), next("drB")]);
    }
    const { waiting } = await queueOf(c, "drA");
    expect(waiting).toHaveLength(10);
    const [w0, w1, w2] = waiting as [QueueVisit, QueueVisit, QueueVisit];
    await done(c, w1, "move", { direction: "up", swapWithVisitId: w0.id });
    await done(c, w2, "cancel", { reason: "Could not wait" });
    const started = await next("drA");
    expect(started.id).toBe(w1.id);
    await done(c, started, "correct", {
      to: "waiting",
      reopenVisitId: started.replacedVisitId,
    });

    const status = { status: "absent", expectedStatus: "available" };
    await call(c, "POST", `/doctors/${doctorId(c, "drB")}/availability`, status);
    for (const v of (await queueOf(c, "drB")).waiting.slice(0, 5)) {
      await done(c, v, "reassign", { doctorId: doctorId(c, "drA") });
    }
    const after = await board(c);
    expect(after.doctors.map((d) => d.waiting.length)).toEqual([14, 5]);
    await kit.assertConsistent(c);
  });

  it("closes with patients still waiting, refuses new ones, and opens again", async () => {
    const id = newId();
    expect((await close(id)).statusCode).toBe(201);
    expect((await close(id)).statusCode).toBe(200);
    expect(problem(await close())).toEqual([409, "invalid_transition"]);
    expect((await board(c)).closure).toMatchObject({ id, closedBy: "User reception" });
    const [snapshot] = await suite.fx.admin`select unresolved_snapshot as s
      from app.clinic_day_closures where id = ${id}`;
    expect([snapshot?.s.waiting.length, snapshot?.s.consulting.length]).toEqual([19, 2]);

    const body = { patientId: await patient(c), doctorId: doctorId(c, "drA") };
    expect(problem(await create(c, body))).toEqual([409, "clinic_day_closed"]);
    // Work on the visits that are already there goes on.
    await next("drA");
    await next("drB");

    const reopened = await call(c, "POST", "/clinic-day/reopen", { closureId: id });
    expect(reopened.json()).toMatchObject({ id, reopenedAt: expect.any(String) });
    expect((await board(c)).closure).toBeUndefined();
    const again = await call(c, "POST", "/clinic-day/reopen", { closureId: id });
    expect(problem(again)).toEqual([409, "stale_version"]);
    expect((await create(c, body)).statusCode).toBe(201);
    expect((await close()).statusCode).toBe(201);
    const audits = await suite.fx.admin`select action from app.audit_events
      where clinic_id = ${c.id} and entity_type = 'clinic_day' order by id`;
    expect(audits.map((a) => a.action)).toEqual([
      "clinic_day.closed",
      "clinic_day.reopened",
      "clinic_day.closed",
    ]);
  });

  it("the next morning is open and empty, with the leftovers listed", async () => {
    const left = (await board(c)).doctors.flatMap((d) => [
      ...d.waiting,
      ...(d.consulting ? [d.consulting] : []),
    ]);
    await kit.nextDay(c);
    const morning = await board(c);
    expect(morning.closure).toBeUndefined();
    expect(morning.finished).toEqual([]);
    expect(morning.doctors.map((d) => d.availability.status)).toEqual(["available", "available"]);
    expect(morning.earlier.map((v) => v.id).sort()).toEqual(left.map((v) => v.id).sort());
    for (const v of morning.earlier) {
      const res =
        v.status === "consulting"
          ? await act(c, v, "complete")
          : await act(c, v, "correct", { to: "completed" });
      expect(res.statusCode).toBe(200);
    }
    expect((await board(c)).earlier).toEqual([]);
    await kit.assertConsistent(c);
  });
});
