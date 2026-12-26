import { expect, it } from "vitest";
import { appointmentKit } from "./helpers/appointment-kit";
import { useApiSuite } from "./helpers/suite";

const suite = useApiSuite();
const kit = appointmentKit(suite);
const { create, doctorId, patient, queueOf } = kit.queue;

/** The phase's exit: neither walk-ins nor appointments get a better place by themselves. */
it("20 appointments and 20 walk-ins with two doctors: the order is that of being added", async () => {
  const c = await kit.seedClinic();
  const added: Record<"drA" | "drB", string[]> = { drA: [], drB: [] };
  const doctorOf = (i: number) => (i % 2 ? "drA" : "drB");

  // Booked for later and later times, but arriving in the opposite order.
  const booked = [];
  for (let i = 0; i < 20; i++) {
    booked.push(await kit.bookToday(c, 5 + i * 5, { doctorId: doctorId(c, doctorOf(i)) }));
  }
  for (const [i, a] of [...booked.entries()].reverse()) {
    const who = doctorOf(i);
    const walkIn = await create(c, { patientId: await patient(c), doctorId: doctorId(c, who) });
    added[who].push(walkIn.json().id);

    const arrived = await kit.done(c, a, "arrive");
    const visit = arrived.visit ?? { id: "", version: 0 };
    expect((await queueOf(c, who)).waiting).toHaveLength(added[who].length); // not in the queue yet
    await kit.queue.done(c, visit, "add-to-queue", { doctorId: doctorId(c, who) });
    added[who].push(visit.id);
  }

  for (const who of ["drA", "drB"] as const) {
    const { waiting } = await queueOf(c, who);
    expect(waiting.map((v) => v.id)).toEqual(added[who]);
  }

  // The whole day is seen, each start completing the one before.
  for (const who of ["drA", "drB"] as const) {
    let consulting: string | null = null;
    for (const v of (await queueOf(c, who)).waiting) {
      await kit.queue.done(
        c,
        v,
        "start-consulting",
        { expectedConsultingVisitId: consulting },
        who,
      );
      consulting = v.id;
    }
    const last = (await queueOf(c, who)).consulting;
    await kit.queue.done(c, last ?? { id: "", version: 0 }, "complete", {}, who);
  }
  const statuses = await suite.fx.admin`select status, count(*)::int as n from app.appointments
    where clinic_id = ${c.id} group by 1`;
  expect(statuses.map((r) => [r.status, r.n])).toEqual([["completed", 20]]);
  await kit.assertConsistent(c);
}, 60_000);
