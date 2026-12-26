import {
  type ConsultationNote,
  newId,
  type PatientVisitListResponse,
  type QueueVisit,
  type VisitDetail,
} from "@oneswasth/shared";
import { beforeAll, describe, expect, it } from "vitest";
import { problem, type QueueClinic, type QueueUser, queueKit } from "./helpers/queue-kit";
import { useApiSuite } from "./helpers/suite";

const suite = useApiSuite();
const kit = queueKit(suite);
const { act, call, create, done, doctorId, patient, queued } = kit;
const { admin } = suite.fx;

/** One clinic per topic: a doctor has one patient in consultation at a time. */
const clinics = {} as Record<"notes" | "rules" | "history" | "paging" | "races", QueueClinic>;
beforeAll(async () => {
  const names = ["notes", "rules", "history", "paging", "races"] as const;
  await Promise.all(
    names.map(async (n) => {
      clinics[n] = await kit.seedClinic();
    }),
  );
});

const addNote = (
  c: QueueClinic,
  visitId: string,
  body: string,
  { id = newId(), who = "drA" as QueueUser } = {},
) => call(c, "POST", `/visits/${visitId}/notes`, { id, body }, who);

async function detail(c: QueueClinic, visitId: string, who: QueueUser = "drA") {
  const res = await call(c, "GET", `/visits/${visitId}`, undefined, who);
  expect(res.statusCode).toBe(200);
  return res.json() as VisitDetail;
}

async function history(c: QueueClinic, patientId: string, query = "", who: QueueUser = "drA") {
  const res = await call(c, "GET", `/patients/${patientId}/visits${query}`, undefined, who);
  expect(res.statusCode).toBe(200);
  return res.json() as PatientVisitListResponse;
}

/** Puts the visit in consultation; whoever was there is completed. */
async function start(c: QueueClinic, visit: QueueVisit, who: "drA" | "drB" = "drA") {
  const current = (await kit.queueOf(c, who)).consulting;
  return done(c, visit, "start-consulting", { expectedConsultingVisitId: current?.id ?? null });
}
const consulting = async (c: QueueClinic) => start(c, await queued(c));

describe("adding notes", () => {
  it("keeps the original and adds amendments below it, without touching the visit's version", async () => {
    const c = clinics.notes;
    const visit = await consulting(c);
    const first = await addNote(c, visit.id, "  Viral fever.\n\nRest and fluids.  ");
    expect(first.statusCode).toBe(201);
    expect(first.json()).toEqual({
      id: expect.any(String),
      entryNumber: 1,
      doctorName: "User drA",
      body: "Viral fever.\n\nRest and fluids.",
      createdAt: expect.any(String),
    });
    const completed = await done(c, visit, "complete");
    expect((await addNote(c, visit.id, "Advised a blood test.")).statusCode).toBe(201);

    const seen = await detail(c, visit.id);
    expect(seen.notes.map((n) => [n.entryNumber, n.body])).toEqual([
      [1, "Viral fever.\n\nRest and fluids."],
      [2, "Advised a blood test."],
    ]);
    expect(seen).toMatchObject({ status: "completed", version: completed.version });
  });

  it("a replay returns the stored entry; the id cannot be used for anything else", async () => {
    const c = clinics.notes;
    const visit = await consulting(c);
    const id = newId();
    const first = await addNote(c, visit.id, "Once", { id });
    const again = await addNote(c, visit.id, "Once", { id });
    expect([first.statusCode, again.statusCode]).toEqual([201, 200]);
    expect(again.json()).toEqual(first.json());
    expect((await detail(c, visit.id)).notes).toHaveLength(1);

    const other = await consulting(c);
    expect(problem(await addNote(c, other.id, "Once", { id }))).toEqual([400, "validation_failed"]);
    const elsewhere = clinics.rules;
    const foreign = await consulting(elsewhere);
    expect(problem(await addNote(elsewhere, foreign.id, "Once", { id }))).toEqual([
      400,
      "validation_failed",
    ]);
  });

  it("audits and signals the note without its text", async () => {
    const c = clinics.notes;
    const visit = await consulting(c);
    const { id } = (await addNote(c, visit.id, "Secret finding")).json() as ConsultationNote;
    const audits = await admin`select action, after from app.audit_events where entity_id = ${id}`;
    expect(audits).toEqual([
      { action: "consultation_note.added", after: { visitId: visit.id, entryNumber: 1 } },
    ]);
    const signals =
      await admin`select payload from realtime.messages where topic = ${`clinic:${c.id}`} order by inserted_at`;
    expect(signals.at(-1)?.payload).toMatchObject({ entity: "visit", entityId: visit.id });
    expect(JSON.stringify(signals)).not.toContain("Secret");
  });

  it("refuses an empty note and one that is too long", async () => {
    const c = clinics.notes;
    const visit = await consulting(c);
    for (const body of ["", " \n ", "a".repeat(5001)]) {
      expect(problem(await addNote(c, visit.id, body))).toEqual([400, "validation_failed"]);
    }
  });
});

describe("who may write, and when", () => {
  it("only the visit's doctor writes; everyone else reads", async () => {
    const c = clinics.rules;
    const visit = await consulting(c);
    await addNote(c, visit.id, "Mine");
    expect(problem(await addNote(c, visit.id, "Not mine", { who: "drB" }))).toEqual([
      403,
      "forbidden",
    ]);
    expect(await detail(c, visit.id)).toMatchObject({ canAddNote: true });
    for (const who of ["drB", "reception"] as const) {
      const seen = await detail(c, visit.id, who);
      expect(seen.canAddNote).toBe(false);
      expect(seen.notes.map((n) => n.body)).toEqual(["Mine"]);
    }
  });

  it("refuses a visit that has not started, was cancelled or has no doctor", async () => {
    const c = clinics.rules;
    const waiting = await queued(c);
    expect(problem(await addNote(c, waiting.id, "Early"))).toEqual([409, "invalid_transition"]);
    expect((await detail(c, waiting.id)).canAddNote).toBe(false);
    await done(c, waiting, "cancel", { reason: "Had to leave" });
    expect(problem(await addNote(c, waiting.id, "Late"))).toEqual([409, "invalid_transition"]);
    expect(await detail(c, waiting.id)).toMatchObject({
      status: "cancelled",
      cancelReason: "Had to leave",
      canAddNote: false,
    });
    const arrived = await create(c, { patientId: await patient(c), addToQueue: false });
    expect(problem(await addNote(c, arrived.json().id, "Nobody's"))).toEqual([403, "forbidden"]);
  });

  it("a note stays when the visit is corrected and goes to another doctor, who may add to it", async () => {
    const c = clinics.rules;
    const visit = await consulting(c);
    const id = newId();
    await addNote(c, visit.id, "From A", { id });
    const back = await done(c, visit, "correct", { to: "waiting" });
    expect((await detail(c, visit.id)).notes).toHaveLength(1);
    expect((await addNote(c, visit.id, "From A", { id })).statusCode).toBe(200); // a late retry
    const moved = await done(c, back, "reassign", { doctorId: doctorId(c, "drB") });
    await start(c, moved, "drB");
    expect((await addNote(c, visit.id, "From B", { who: "drB" })).statusCode).toBe(201);
    expect(problem(await addNote(c, visit.id, "A again"))).toEqual([403, "forbidden"]);
    const { notes } = await detail(c, visit.id);
    expect(notes.map((n) => [n.doctorName, n.body])).toEqual([
      ["User drA", "From A"],
      ["User drB", "From B"],
    ]);
  });

  it("a visit of an earlier day still takes notes", async () => {
    const c = await kit.seedClinic();
    const visit = await consulting(c);
    await done(c, visit, "complete");
    await kit.nextDay(c);
    expect((await addNote(c, visit.id, "Remembered later")).statusCode).toBe(201);
  });
});

describe("a patient's history", () => {
  it("shows doctors the reason and the start of the original; reception only that notes exist", async () => {
    const c = clinics.history;
    const patientId = await patient(c);
    const visit = (
      await create(c, { patientId, doctorId: doctorId(c, "drA"), reason: "Fever since Monday" })
    ).json() as QueueVisit;
    await start(c, visit);
    await addNote(c, visit.id, `Original ${"x".repeat(300)}`);
    await addNote(c, visit.id, "Amended text");

    const row = {
      id: visit.id,
      visitNumber: visit.visitNumber,
      type: "walk_in",
      status: "consulting",
      clinicDate: visit.clinicDate,
      registeredAt: visit.registeredAt,
      doctorId: doctorId(c, "drA"),
      doctorName: "User drA",
      noteCount: 2,
      documents: { prescriptions: 0, medicalReports: 0, others: 0 },
    };
    const forDoctor = await history(c, patientId, "", "drB");
    expect(forDoctor.clinicDate).toBe(visit.clinicDate);
    expect(forDoctor.items).toEqual([
      {
        ...row,
        reason: "Fever since Monday",
        notePreview: `Original ${"x".repeat(151)}`,
      },
    ]);
    expect((await history(c, patientId, "", "reception")).items).toEqual([row]);
  });

  it("is empty for a patient who never came", async () => {
    const c = clinics.history;
    const { items, nextCursor } = await history(c, await patient(c));
    expect([items, nextCursor]).toEqual([[], undefined]);
  });

  it("pages newest first and filters by status", async () => {
    const c = clinics.paging;
    const patientId = await patient(c);
    const numbers: number[] = [];
    for (let i = 0; i < 5; i++) {
      const visit = (
        await create(c, { patientId, doctorId: doctorId(c, "drA") })
      ).json() as QueueVisit;
      numbers.unshift(visit.visitNumber);
      if (i % 2) {
        await done(c, await start(c, visit), "complete");
      } else {
        await done(c, visit, "cancel");
      }
    }
    const seen: number[] = [];
    let cursor: string | undefined;
    do {
      const next: string = cursor ? `&cursor=${cursor}` : "";
      const page = await history(c, patientId, `?limit=2${next}`);
      expect(page.items.length).toBeLessThanOrEqual(2);
      seen.push(...page.items.map((v) => v.visitNumber));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual(numbers);
    const completed = await history(c, patientId, "?status=completed&limit=1");
    expect(completed.items.map((v) => v.visitNumber)).toEqual([numbers[1]]);
    const bad = await call(c, "GET", `/patients/${patientId}/visits?cursor=nonsense`);
    expect(bad.statusCode).toBe(400);
  });
});

describe("at the same time", () => {
  it("notes sent together each get their own number", async () => {
    const c = clinics.races;
    const visit = await consulting(c);
    const all = await Promise.all(["a", "b", "c"].map((text) => addNote(c, visit.id, text)));
    expect(all.map((r) => r.statusCode)).toEqual([201, 201, 201]);
    expect((await detail(c, visit.id)).notes.map((n) => n.entryNumber)).toEqual([1, 2, 3]);
  });

  it("the same note sent twice is stored once", async () => {
    const c = clinics.races;
    const visit = await consulting(c);
    const id = newId();
    const all = await Promise.all([1, 2].map(() => addNote(c, visit.id, "Twice", { id })));
    expect(all.map((r) => r.statusCode).sort()).toEqual([200, 201]);
    expect((await detail(c, visit.id)).notes).toHaveLength(1);
  });

  it("a note during queue commands on the same visits never deadlocks", async () => {
    const c = clinics.races;
    const visit = await consulting(c);
    const next = await queued(c);
    const [started, ...notes] = await Promise.all([
      act(c, next, "start-consulting", { expectedConsultingVisitId: visit.id }),
      addNote(c, visit.id, "While completing"),
      addNote(c, visit.id, "And again"),
      addNote(c, next.id, "While starting"),
    ]);
    expect(started?.statusCode).toBe(200);
    expect(notes.slice(0, 2).map((r) => r.statusCode)).toEqual([201, 201]);
    expect([201, 409]).toContain(notes[2]?.statusCode);
    await kit.assertConsistent(c);
  });
});

describe("when patients were last seen", () => {
  it("lists carry the last visit; the doctor's own recently seen come newest first, once each", async () => {
    const c = await kit.seedClinic();
    const [x, y, waiting] = [await patient(c), await patient(c), await patient(c)];
    const see = async (patientId: string, who: "drA" | "drB") => {
      const res = await create(c, { patientId, doctorId: doctorId(c, who) });
      const visit = await start(c, res.json(), who);
      return done(c, visit, "complete");
    };
    await see(x, "drA");
    await see(y, "drA");
    const lastOfX = await see(x, "drA");
    const lastOfY = await see(y, "drB");
    await create(c, { patientId: waiting, doctorId: doctorId(c, "drA") });
    const cancelled = await create(c, { patientId: x, doctorId: doctorId(c, "drB") });
    await done(c, cancelled.json(), "cancel");

    const recent = await call(c, "GET", "/patients/recently-seen", undefined, "drA");
    expect(recent.json().items.map((p: { id: string }) => p.id)).toEqual([x, y]);
    const lastVisits = {
      [x]: { visitId: lastOfX.id, clinicDate: lastOfX.clinicDate, doctorName: "User drA" },
      [y]: { visitId: lastOfY.id, clinicDate: lastOfY.clinicDate, doctorName: "User drB" },
      [waiting]: undefined,
    };
    const search = await call(c, "POST", "/patients/search", {});
    for (const items of [recent.json().items, search.json().items]) {
      for (const p of items as { id: string; lastVisit?: unknown }[]) {
        expect(p.lastVisit).toEqual(lastVisits[p.id]);
      }
    }
    expect(search.json().items).toHaveLength(3);
  });
});
