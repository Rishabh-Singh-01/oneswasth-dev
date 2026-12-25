import { describe, expect, it } from "vitest";
import {
  AddNoteRequest,
  Availability,
  acceptsNotes,
  blocksAssignment,
  CorrectVisitRequest,
  CreateVisitRequest,
  canTransitionVisit,
  correctionsOf,
  formatVisitNumber,
  newId,
  VisitStatus,
} from "../src";

const ALLOWED = new Set([
  "registered>waiting",
  "registered>cancelled",
  "waiting>consulting",
  "waiting>cancelled",
  "consulting>completed",
]);
const PAIRS = VisitStatus.options.flatMap((from) => VisitStatus.options.map((to) => [from, to]));

describe("canTransitionVisit", () => {
  it.each(PAIRS as [VisitStatus, VisitStatus][])("%s to %s", (from, to) => {
    expect(canTransitionVisit(from, to)).toBe(ALLOWED.has(`${from}>${to}`));
  });
});

describe("correctionsOf", () => {
  it.each<[VisitStatus, VisitStatus[], VisitStatus[]]>([
    ["registered", [], []],
    ["waiting", [], ["completed"]],
    ["consulting", ["waiting", "cancelled"], ["cancelled"]],
    ["completed", ["consulting", "cancelled"], ["cancelled"]],
  ])("%s", (status, today, earlier) => {
    expect(correctionsOf({ status, isEarlierDay: false })).toEqual(today);
    expect(correctionsOf({ status, isEarlierDay: true })).toEqual(earlier);
  });

  it.each(["registered", "waiting", "consulting", "completed"] as const)(
    "a visit cancelled while %s goes back to it, today only",
    (cancelledFrom) => {
      const visit = { status: "cancelled", cancelledFrom } as const;
      expect(correctionsOf({ ...visit, isEarlierDay: false })).toEqual([cancelledFrom]);
      expect(correctionsOf({ ...visit, isEarlierDay: true })).toEqual([]);
    },
  );
});

describe("blocksAssignment", () => {
  it("only the last two statuses stop new patients", () => {
    expect(Availability.options.filter(blocksAssignment)).toEqual([
      "temporarily_unavailable",
      "absent",
    ]);
  });
});

describe("visit requests", () => {
  const base = { id: newId(), patientId: newId() };

  it("needs a doctor to join a queue, but not to record an arrival", () => {
    expect(CreateVisitRequest.safeParse({ ...base, addToQueue: true }).success).toBe(false);
    expect(CreateVisitRequest.safeParse({ ...base, addToQueue: false }).success).toBe(true);
    const queued = { ...base, addToQueue: true, doctorId: newId() };
    expect(CreateVisitRequest.safeParse(queued).success).toBe(true);
  });

  it("refuses a reason over 200 characters", () => {
    const long = { ...base, addToQueue: false, reason: "a".repeat(201) };
    expect(CreateVisitRequest.safeParse(long).success).toBe(false);
  });

  it("reopens the previous visit only together with a move back to waiting", () => {
    const body = { expectedVersion: 1, reopenVisitId: newId() };
    expect(CorrectVisitRequest.safeParse({ ...body, to: "waiting" }).success).toBe(true);
    expect(CorrectVisitRequest.safeParse({ ...body, to: "cancelled" }).success).toBe(false);
  });
});

describe("formatVisitNumber", () => {
  it("adds the VIS prefix", () => {
    expect(formatVisitNumber(1001)).toBe("VIS-1001");
  });
});

describe("acceptsNotes", () => {
  it.each([
    ["registered", false],
    ["waiting", false],
    ["consulting", true],
    ["completed", true],
    ["cancelled", false],
  ] as const)("%s: %s", (status, expected) => {
    expect(acceptsNotes(status)).toBe(expected);
  });
});

describe("AddNoteRequest", () => {
  const parse = (body: string) => AddNoteRequest.safeParse({ id: newId(), body });

  it("trims the ends and keeps the line breaks inside", () => {
    expect(parse("  Fever\n\nRest \n").data?.body).toBe("Fever\n\nRest");
  });

  it("refuses an empty note and one over 5,000 characters", () => {
    expect(parse(" \n ").success).toBe(false);
    expect(parse("a".repeat(5000)).success).toBe(true);
    expect(parse("a".repeat(5001)).success).toBe(false);
  });
});
