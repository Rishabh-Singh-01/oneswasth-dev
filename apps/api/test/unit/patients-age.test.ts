import { describe, expect, it } from "vitest";
import { ageFacts, assertNotFuture, patchedAge } from "../../src/modules/patients/patients.age";

const TODAY = "2026-12-25";

describe("ageFacts", () => {
  it("stores one fact: a date of birth wins, an age is kept with its day", () => {
    const none = { dob: null, ageYears: null, ageRecordedOn: null };
    expect(ageFacts("1990-05-01", 77, TODAY)).toEqual({ ...none, dob: "1990-05-01" });
    expect(ageFacts(null, 40, TODAY)).toEqual({ ...none, ageYears: 40, ageRecordedOn: TODAY });
    expect(ageFacts(null, 0, TODAY)).toEqual({ ...none, ageYears: 0, ageRecordedOn: TODAY });
    expect(ageFacts(null, null, TODAY)).toEqual(none);
  });
});

describe("patchedAge", () => {
  const byAge = { dob: null, ageYears: 40, ageRecordedOn: "2024-01-01" };
  const byDob = { dob: "1990-05-01", ageYears: null, ageRecordedOn: null };
  const none = { dob: null, ageYears: null, ageRecordedOn: null };

  it("keeps the recorded day when neither fact is edited", () => {
    expect(patchedAge(byAge, {}, TODAY)).toEqual(byAge);
    expect(patchedAge(byDob, {}, TODAY)).toEqual(byDob);
  });
  it("one fact replaces the other", () => {
    expect(patchedAge(byAge, { dob: "1990-05-01" }, TODAY)).toEqual(byDob);
    expect(patchedAge(byDob, { ageYears: 41 }, TODAY)).toEqual({
      dob: null,
      ageYears: 41,
      ageRecordedOn: TODAY,
    });
  });
  it("null clears only the fact it names", () => {
    expect(patchedAge(byAge, { ageYears: null }, TODAY)).toEqual(none);
    expect(patchedAge(byDob, { dob: null }, TODAY)).toEqual(none);
    expect(patchedAge(byAge, { dob: null }, TODAY)).toEqual(byAge);
  });
});

describe("assertNotFuture", () => {
  it("accepts today and refuses tomorrow", () => {
    expect(() => assertNotFuture(TODAY, TODAY)).not.toThrow();
    expect(() => assertNotFuture(null, TODAY)).not.toThrow();
    expect(() => assertNotFuture("2026-12-26", TODAY)).toThrow("future");
  });
});
