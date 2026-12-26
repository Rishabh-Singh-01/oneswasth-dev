import { describe, expect, it } from "vitest";
import {
  CreateVisitRequest,
  canReopenFollowUp,
  canTransitionFollowUp,
  dueStateOf,
  FOLLOW_UPS_PER_VISIT_MAX,
  FollowUpListQuery,
  FollowUpStatus,
  newId,
  UpdateFollowUpRequest,
} from "../src";

const ALLOWED = new Set(["active>completed", "active>cancelled"]);
const PAIRS = FollowUpStatus.options.flatMap((from) =>
  FollowUpStatus.options.map((to) => [from, to] as const),
);

describe("canTransitionFollowUp", () => {
  it.each(PAIRS)("%s to %s", (from, to) => {
    expect(canTransitionFollowUp(from, to)).toBe(ALLOWED.has(`${from}>${to}`));
  });
});

describe("canReopenFollowUp", () => {
  it.each([
    ["active", false, false],
    ["cancelled", false, true],
    ["completed", false, true],
    ["completed", true, false], // by correcting its visit
  ] as const)("%s, by its visit: %s", (status, completedByVisit, expected) => {
    expect(canReopenFollowUp({ status, completedByVisit })).toBe(expected);
  });
});

describe("dueStateOf", () => {
  it.each([
    ["2026-12-25", "overdue"],
    ["2026-12-26", "due_today"],
    ["2026-12-27", "upcoming"],
    ["2027-01-01", "upcoming"],
  ] as const)("%s seen on 26 Dec 2026", (dueDate, state) => {
    expect(dueStateOf(dueDate, "2026-12-26")).toBe(state);
  });
});

describe("contracts", () => {
  it("an edit must change something, and null clears", () => {
    expect(UpdateFollowUpRequest.safeParse({ expectedVersion: 1 }).success).toBe(false);
    const cleared = { expectedVersion: 1, instructions: null, assignedDoctorId: null };
    expect(UpdateFollowUpRequest.parse(cleared)).toEqual(cleared);
  });
  it("the doctor filter takes an id or `unassigned`", () => {
    expect(FollowUpListQuery.parse({}).view).toBe("due");
    expect(FollowUpListQuery.safeParse({ doctorId: "unassigned" }).success).toBe(true);
    expect(FollowUpListQuery.safeParse({ doctorId: newId() }).success).toBe(true);
    expect(FollowUpListQuery.safeParse({ doctorId: "mine" }).success).toBe(false);
  });
  it("a visit names each follow-up once, and not too many", () => {
    const visit = { id: newId(), patientId: newId(), addToQueue: false };
    const ref = () => ({ id: newId(), expectedVersion: 1 });
    const accepts = (followUps: unknown) =>
      CreateVisitRequest.safeParse({ ...visit, followUps }).success;
    const one = ref();
    expect(accepts([one, ref()])).toBe(true);
    expect(accepts([one, one])).toBe(false);
    expect(accepts(Array.from({ length: FOLLOW_UPS_PER_VISIT_MAX + 1 }, ref))).toBe(false);
  });
});
