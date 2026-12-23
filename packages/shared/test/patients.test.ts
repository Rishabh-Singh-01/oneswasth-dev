import { describe, expect, it } from "vitest";
import {
  ageOn,
  CreatePatientRequest,
  canTransitionCorrection,
  formatPatientNumber,
  newId,
  SearchPatientsRequest,
  SuggestCorrectionRequest,
  UpdatePatientRequest,
} from "../src";

const dob = (d: string) => ({ dob: d, ageYears: null, ageRecordedOn: null });
const told = (ageYears: number, ageRecordedOn: string) => ({ dob: null, ageYears, ageRecordedOn });

describe("ageOn", () => {
  it.each([
    ["the day before the birthday", dob("1972-03-12"), "2026-03-11", 53],
    ["on the birthday", dob("1972-03-12"), "2026-03-12", 54],
    ["born today", dob("2026-12-24"), "2026-12-24", 0],
    ["29 Feb, on 28 Feb of a common year", dob("2004-02-29"), "2026-02-28", 21],
    ["29 Feb, on 1 March of a common year", dob("2004-02-29"), "2026-03-01", 22],
    ["a told age, the same day", told(54, "2026-12-24"), "2026-12-24", 54],
    ["a told age, just under a year later", told(54, "2026-12-24"), "2027-12-23", 54],
    ["a told age, two years later", told(54, "2026-12-24"), "2028-12-24", 56],
    ["age 0 is an age", told(0, "2026-12-24"), "2026-12-25", 0],
  ])("%s", (_name, facts, today, want) => {
    expect(ageOn(facts, today)).toBe(want);
  });

  it("is null when neither fact is known", () => {
    expect(ageOn({ dob: null, ageYears: null, ageRecordedOn: null }, "2026-12-24")).toBeNull();
  });
});

describe("formatPatientNumber", () => {
  it("adds the PAT prefix", () => {
    expect(formatPatientNumber(1042)).toBe("PAT-1042");
  });
});

describe("canTransitionCorrection", () => {
  it("resolves an open suggestion once", () => {
    expect(canTransitionCorrection("open", "applied")).toBe(true);
    expect(canTransitionCorrection("open", "dismissed")).toBe(true);
    expect(canTransitionCorrection("applied", "dismissed")).toBe(false);
    expect(canTransitionCorrection("dismissed", "open")).toBe(false);
  });
});

describe("patient requests", () => {
  const base = { id: newId(), fullName: "Ramesh Patil" };

  it("needs only a name", () => {
    expect(CreatePatientRequest.safeParse(base).success).toBe(true);
    expect(CreatePatientRequest.safeParse({ ...base, fullName: "  " }).success).toBe(false);
  });

  it.each([
    ["an age over 120", { ageYears: 121 }],
    ["a negative age", { ageYears: -1 }],
    ["a date of birth before 1900", { dob: "1899-12-31" }],
    ["a date that does not exist", { dob: "2026-02-30" }],
    ["a landline as the mobile", { mobileE164: "+912012345678" }],
    ["an unknown field", { clinicId: newId() }],
  ])("rejects %s", (_name, extra) => {
    expect(CreatePatientRequest.safeParse({ ...base, ...extra }).success).toBe(false);
  });

  it("an update needs a field, and null clears all but the name", () => {
    expect(UpdatePatientRequest.safeParse({ expectedVersion: 1 }).success).toBe(false);
    expect(UpdatePatientRequest.safeParse({ expectedVersion: 1, dob: null }).success).toBe(true);
    expect(UpdatePatientRequest.safeParse({ expectedVersion: 1, fullName: null }).success).toBe(
      false,
    );
  });

  it("a search defaults the page size and trims the text", () => {
    expect(SearchPatientsRequest.parse({ query: " ram " })).toEqual({ query: "ram", limit: 50 });
  });

  it("a correction needs a note of at most 500 characters", () => {
    const id = newId();
    expect(SuggestCorrectionRequest.safeParse({ id, note: " " }).success).toBe(false);
    expect(SuggestCorrectionRequest.safeParse({ id, note: "a".repeat(501) }).success).toBe(false);
  });
});
