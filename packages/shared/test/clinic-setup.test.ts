import { describe, expect, it } from "vitest";
import {
  ClinicDate,
  CreateDateExceptionRequest,
  canTransitionMembership,
  formatIndianPhone,
  isOutsideClinicHours,
  normalizeIndianPhone,
  type SetupFacts,
  setupChecklist,
  TimeOfDay,
  UpdateClinicRequest,
  UpdateDoctorRequest,
  WeeklyBlocks,
  WeeklyHours,
} from "../src";

const block = (weekday: number, startsAt: string, endsAt: string) => ({
  weekday,
  startsAt,
  endsAt,
});
const issueMessages = (r: { success: boolean; error?: { issues: { message: string }[] } }) =>
  r.error?.issues.map((i) => i.message) ?? [];

describe("TimeOfDay", () => {
  it.each(["00:00", "09:05", "23:55"])("accepts %s", (t) => {
    expect(TimeOfDay.safeParse(t).success).toBe(true);
  });
  it.each(["24:00", "9:00", "09:03", "09:60", "09:00:00", ""])("rejects %j", (t) => {
    expect(TimeOfDay.safeParse(t).success).toBe(false);
  });
});

describe("ClinicDate", () => {
  it("accepts a real day and rejects an impossible one", () => {
    expect(ClinicDate.safeParse("2026-12-20").success).toBe(true);
    expect(ClinicDate.safeParse("2026-02-30").success).toBe(false);
    expect(ClinicDate.safeParse("20-12-2026").success).toBe(false);
  });
});

describe("WeeklyBlocks", () => {
  it("accepts split shifts that touch but do not overlap", () => {
    const r = WeeklyBlocks.safeParse([
      block(1, "09:00", "13:00"),
      block(1, "13:00", "17:00"),
      block(2, "10:00", "12:00"),
    ]);
    expect(r.success).toBe(true);
  });

  it("rejects overlapping blocks on the same day and points at the later one", () => {
    const r = WeeklyBlocks.safeParse([block(1, "09:00", "13:00"), block(1, "12:55", "17:00")]);
    expect(issueMessages(r)).toEqual(["overlap"]);
    expect(r.error?.issues[0]?.path).toEqual([1]);
  });

  it("allows the same hours on different days", () => {
    expect(
      WeeklyBlocks.safeParse([block(1, "09:00", "13:00"), block(2, "09:00", "13:00")]).success,
    ).toBe(true);
  });

  it.each([
    ["10:00", "10:00"],
    ["11:00", "10:00"],
  ])("rejects start %s, end %s", (a, b) => {
    expect(issueMessages(WeeklyBlocks.safeParse([block(3, a, b)]))).toEqual(["end_before_start"]);
  });

  it("rejects an unknown weekday and extra keys", () => {
    expect(WeeklyBlocks.safeParse([block(0, "09:00", "10:00")]).success).toBe(false);
    expect(WeeklyBlocks.safeParse([block(8, "09:00", "10:00")]).success).toBe(false);
    expect(WeeklyBlocks.safeParse([{ ...block(1, "09:00", "10:00"), extra: 1 }]).success).toBe(
      false,
    );
  });

  it("rejects more than 6 blocks on one day", () => {
    const seven = Array.from({ length: 7 }, (_, i) =>
      block(1, `${String(8 + i).padStart(2, "0")}:00`, `${String(8 + i).padStart(2, "0")}:30`),
    );
    expect(issueMessages(WeeklyBlocks.safeParse(seven))).toEqual(["too_many_blocks"]);
  });

  it("accepts an empty week", () => {
    expect(WeeklyBlocks.safeParse([]).success).toBe(true);
  });
});

describe("WeeklyHours", () => {
  it("applies the same rules to clinic opening hours", () => {
    const ok = [{ weekday: 1, opensAt: "09:00", closesAt: "17:00" }];
    const bad = [
      { weekday: 1, opensAt: "09:00", closesAt: "17:00" },
      { weekday: 1, opensAt: "16:00", closesAt: "18:00" },
    ];
    expect(WeeklyHours.safeParse(ok).success).toBe(true);
    expect(issueMessages(WeeklyHours.safeParse(bad))).toEqual(["overlap"]);
  });
});

describe("isOutsideClinicHours", () => {
  const hours = [
    { weekday: 1, opensAt: "09:00", closesAt: "13:00" },
    { weekday: 1, opensAt: "16:00", closesAt: "20:00" },
  ];
  it("is false inside an opening interval, boundaries included", () => {
    expect(isOutsideClinicHours(block(1, "09:00", "13:00"), hours)).toBe(false);
    expect(isOutsideClinicHours(block(1, "17:00", "19:30"), hours)).toBe(false);
  });
  it("is true across the gap, past closing, or on a closed day", () => {
    expect(isOutsideClinicHours(block(1, "12:00", "17:00"), hours)).toBe(true);
    expect(isOutsideClinicHours(block(1, "19:00", "20:05"), hours)).toBe(true);
    expect(isOutsideClinicHours(block(2, "09:00", "10:00"), hours)).toBe(true);
  });
});

describe("CreateDateExceptionRequest", () => {
  const id = "0197f3a0-7b1e-7c3a-9d2e-1a2b3c4d5e6f";
  it("accepts a closed day without times", () => {
    expect(
      CreateDateExceptionRequest.safeParse({
        id,
        date: "2026-12-25",
        kind: "closed",
        note: " Christmas ",
      }).success,
    ).toBe(true);
  });
  it("rejects times on a closed day", () => {
    const r = CreateDateExceptionRequest.safeParse({
      id,
      date: "2026-12-25",
      kind: "closed",
      opensAt: "09:00",
    });
    expect(issueMessages(r)).toEqual(["times_not_allowed"]);
  });
  it("requires both times, in order, for modified hours", () => {
    const base = { id, date: "2026-12-31", kind: "modified_hours" };
    expect(issueMessages(CreateDateExceptionRequest.safeParse(base))).toEqual(["times_required"]);
    expect(
      issueMessages(CreateDateExceptionRequest.safeParse({ ...base, opensAt: "10:00" })),
    ).toEqual(["times_required"]);
    expect(
      issueMessages(
        CreateDateExceptionRequest.safeParse({ ...base, opensAt: "12:00", closesAt: "10:00" }),
      ),
    ).toEqual(["end_before_start"]);
    expect(
      CreateDateExceptionRequest.safeParse({ ...base, opensAt: "10:00", closesAt: "12:00" })
        .success,
    ).toBe(true);
  });
});

describe("update requests", () => {
  it("need at least one field besides expectedVersion", () => {
    expect(UpdateClinicRequest.safeParse({ expectedVersion: 1 }).success).toBe(false);
    expect(UpdateDoctorRequest.safeParse({ expectedVersion: 1 }).success).toBe(false);
    expect(UpdateClinicRequest.safeParse({ expectedVersion: 1, city: null }).success).toBe(true);
    expect(UpdateDoctorRequest.safeParse({ expectedVersion: 1, slotMinutes: 15 }).success).toBe(
      true,
    );
  });
  it("reject unknown keys and a slot length off the 5-minute grid", () => {
    expect(UpdateClinicRequest.safeParse({ expectedVersion: 1, name: "A", typo: 1 }).success).toBe(
      false,
    );
    expect(UpdateDoctorRequest.safeParse({ expectedVersion: 1, slotMinutes: 12 }).success).toBe(
      false,
    );
    expect(UpdateDoctorRequest.safeParse({ expectedVersion: 1, slotMinutes: 65 }).success).toBe(
      false,
    );
  });
});

describe("setupChecklist", () => {
  const complete: SetupFacts = {
    name: "Care Clinic",
    address: "12 MG Road",
    city: "Pune",
    primaryPhone: "+912012345678",
    activeOwners: 1,
    scheduledActiveDoctors: 1,
    activeReceptionists: 1,
    activeHoursBlocks: 6,
  };

  it("is complete when every mandatory item is satisfied", () => {
    const c = setupChecklist(complete);
    expect(c.isComplete).toBe(true);
    expect(c.items.map((i) => i.item)).toEqual([
      "clinic_profile",
      "owner_account",
      "doctor",
      "receptionist",
      "clinic_hours",
    ]);
  });

  it.each<[string, Partial<SetupFacts>, string]>([
    ["no address", { address: null }, "clinic_profile"],
    ["blank city", { city: "  " }, "clinic_profile"],
    ["no phone", { primaryPhone: null }, "clinic_profile"],
    ["no owner", { activeOwners: 0 }, "owner_account"],
    ["no scheduled doctor", { scheduledActiveDoctors: 0 }, "doctor"],
    ["no receptionist", { activeReceptionists: 0 }, "receptionist"],
    ["no hours", { activeHoursBlocks: 0 }, "clinic_hours"],
  ])("is incomplete with %s, and only that item is open", (_name, patch, item) => {
    const c = setupChecklist({ ...complete, ...patch });
    expect(c.isComplete).toBe(false);
    expect(c.items.filter((i) => !i.done).map((i) => i.item)).toEqual([item]);
  });
});

describe("canTransitionMembership", () => {
  it("allows only a change of status", () => {
    expect(canTransitionMembership("active", "deactivated")).toBe(true);
    expect(canTransitionMembership("deactivated", "active")).toBe(true);
    expect(canTransitionMembership("active", "active")).toBe(false);
    expect(canTransitionMembership("deactivated", "deactivated")).toBe(false);
  });
});

describe("normalizeIndianPhone", () => {
  it.each([
    ["9876543210", "+919876543210"],
    ["+91 98765 43210", "+919876543210"],
    ["011 2345 6789", "+911123456789"],
    ["+91 22 2345 6789", "+912223456789"],
    ["(020) 2567-1234", "+912025671234"],
  ])("normalizes %s", (input, e164) => {
    expect(normalizeIndianPhone(input)).toBe(e164);
  });
  it.each(["", "12345", "0123456789", "+1 415 555 0100", "abc", "98765 4321"])(
    "rejects %j",
    (input) => {
      expect(normalizeIndianPhone(input)).toBeNull();
    },
  );
  it("formats like a mobile", () => {
    expect(formatIndianPhone("+911123456789")).toBe("+91 11234 56789");
  });
});
