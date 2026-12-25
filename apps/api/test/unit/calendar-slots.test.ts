import { describe, expect, it } from "vitest";
import { doctorDayOf } from "../../src/modules/calendar/calendar.day";
import {
  type DoctorDay,
  flagAfter,
  freeSlotStarts,
  misfitOf,
  noSlotsReason,
  openStretches,
} from "../../src/modules/calendar/calendar.slots";

const h = (hours: number, minutes = 0) => hours * 60 + minutes;
const range = (from: number, to: number) => ({ from, to });

const day = (over: Partial<DoctorDay> = {}): DoctorDay => ({
  clinicHours: [range(h(9), h(18))],
  workingHours: [range(h(10), h(11))],
  slotMinutes: 15,
  isDoctorActive: true,
  isOnLeave: false,
  isAbsent: false,
  ...over,
});
const at = (startMinute: number, slotMinutes = 15) => ({ startMinute, slotMinutes });

describe("open stretches", () => {
  it("are the doctor's blocks within the clinic's hours", () => {
    const split = day({
      clinicHours: [range(h(9), h(13)), range(h(17), h(20))],
      workingHours: [range(h(8), h(10)), range(h(12), h(18)), range(h(21), h(22))],
    });
    expect(openStretches(split)).toEqual([
      range(h(9), h(10)),
      range(h(12), h(13)),
      range(h(17), h(18)),
    ]);
  });

  it("blocks that touch are one stretch", () => {
    const touching = day({ workingHours: [range(h(11), h(12)), range(h(9), h(11))] });
    expect(openStretches(touching)).toEqual([range(h(9), h(12))]);
  });

  it("a closed clinic or a doctor without hours has none", () => {
    expect(openStretches(day({ clinicHours: [] }))).toEqual([]);
    expect(openStretches(day({ workingHours: [] }))).toEqual([]);
  });
});

describe("free slots", () => {
  it("start every slot length from the start of each stretch", () => {
    expect(freeSlotStarts(day(), [])).toEqual([h(10), h(10, 15), h(10, 30), h(10, 45)]);
  });

  it("fit whole: a remainder, or a block shorter than a slot, gives none", () => {
    expect(freeSlotStarts(day({ slotMinutes: 25 }), [])).toEqual([h(10), h(10, 25)]);
    expect(freeSlotStarts(day({ workingHours: [range(h(10), h(10, 10))] }), [])).toEqual([]);
  });

  it("a stretch the clinic's opening cuts short starts at the opening", () => {
    const early = day({ workingHours: [range(h(8, 50), h(9, 30))] });
    expect(freeSlotStarts(early, [])).toEqual([h(9), h(9, 15)]);
  });

  it("leave out what a booking of another length overlaps, not what it touches", () => {
    expect(freeSlotStarts(day(), [at(h(10, 10), 10)])).toEqual([h(10, 30), h(10, 45)]);
    expect(freeSlotStarts(day(), [at(h(10, 15), 15)])).toEqual([h(10), h(10, 30), h(10, 45)]);
  });
});

describe("misfitOf", () => {
  it("names the first reason that applies", () => {
    const all = day({
      isDoctorActive: false,
      clinicHours: [],
      workingHours: [],
      isOnLeave: true,
      isAbsent: true,
    });
    const active = { ...all, isDoctorActive: true };
    const open = { ...active, clinicHours: [range(h(9), h(18))] };
    const working = { ...open, isOnLeave: false };
    expect(misfitOf(all, at(h(10)))).toBe("doctor_inactive");
    expect(misfitOf(active, at(h(10)))).toBe("clinic_closed");
    expect(misfitOf(open, at(h(10)))).toBe("doctor_on_leave");
    expect(misfitOf(working, at(h(10)))).toBe("doctor_absent");
    expect(misfitOf({ ...working, isAbsent: false }, at(h(10)))).toBe("outside_schedule");
  });

  it("a booking off the present slot times still fits", () => {
    expect(misfitOf(day(), at(h(10, 20), 40))).toBeNull();
    expect(misfitOf(day(), at(h(10, 50)))).toBe("outside_schedule");
    expect(misfitOf(day(), at(h(9, 55)))).toBe("outside_schedule");
  });
});

describe("noSlotsReason", () => {
  it.each([
    ["clinic_closed", { clinicHours: [] }],
    ["doctor_off", { workingHours: [] }],
    ["doctor_off", { isDoctorActive: false }],
    ["doctor_off", { workingHours: [range(h(20), h(21))] }],
    ["doctor_absent", { isAbsent: true }],
    ["full", {}],
  ] as const)("%s for %o", (reason, over) => {
    expect(noSlotsReason(day(over))).toBe(reason);
  });
});

describe("flagAfter", () => {
  const none = { attentionReason: null, keptReason: null };

  it("flags, and clears when it fits again", () => {
    expect(flagAfter(none, "clinic_closed")).toEqual({ ...none, attentionReason: "clinic_closed" });
    expect(flagAfter({ ...none, attentionReason: "clinic_closed" }, null)).toEqual(none);
  });

  it("does not raise a kept reason again, but does raise another one", () => {
    const kept = { attentionReason: null, keptReason: "outside_schedule" } as const;
    expect(flagAfter(kept, "outside_schedule")).toEqual(kept);
    expect(flagAfter(kept, "clinic_closed")).toEqual({ ...kept, attentionReason: "clinic_closed" });
  });

  it("forgets a kept reason once it fitted in between", () => {
    const kept = { attentionReason: null, keptReason: "outside_schedule" } as const;
    expect(flagAfter(flagAfter(kept, null), "outside_schedule").attentionReason).toBe(
      "outside_schedule",
    );
  });
});

describe("doctorDayOf", () => {
  const MONDAY = "2026-12-28";
  const rules = {
    today: MONDAY,
    hours: [{ weekday: 1, startsAt: "09:00:00", endsAt: "17:00:00" }],
    holidays: [] as { date: string; startsAt: string | null; endsAt: string | null }[],
    blocks: [{ doctorId: "d", weekday: 1, startsAt: "10:00:00", endsAt: "12:00:00" }],
    exceptions: [] as {
      doctorId: string;
      date: string;
      startsAt: string | null;
      endsAt: string | null;
    }[],
    doctors: [{ id: "d", slotMinutes: 10, isActive: true, isAbsentToday: true }],
  };

  it("uses the week, and Absent today only", () => {
    expect(doctorDayOf(rules, "d", MONDAY)).toMatchObject({
      clinicHours: [range(h(9), h(17))],
      workingHours: [range(h(10), h(12))],
      isAbsent: true,
      isOnLeave: false,
    });
    expect(doctorDayOf(rules, "d", "2027-01-04")?.isAbsent).toBe(false);
    expect(doctorDayOf(rules, "d", "2026-12-29")).toMatchObject({
      clinicHours: [],
      workingHours: [],
    });
    expect(doctorDayOf(rules, "x", MONDAY)).toBeUndefined();
  });

  it("a holiday closes the clinic, special hours replace the opening hours", () => {
    const closed = { date: MONDAY, startsAt: null, endsAt: null };
    expect(doctorDayOf({ ...rules, holidays: [closed] }, "d", MONDAY)?.clinicHours).toEqual([]);
    const special = { ...closed, startsAt: "11:00:00", endsAt: "13:00:00" };
    expect(doctorDayOf({ ...rules, holidays: [special] }, "d", MONDAY)?.clinicHours).toEqual([
      range(h(11), h(13)),
    ]);
  });

  it("leave empties the day; other hours replace it, also on a day off (an extra day)", () => {
    const leave = { doctorId: "d", date: MONDAY, startsAt: null, endsAt: null };
    expect(doctorDayOf({ ...rules, exceptions: [leave] }, "d", MONDAY)).toMatchObject({
      workingHours: [],
      isOnLeave: true,
    });
    const extra = { doctorId: "d", date: "2027-01-03", startsAt: "10:00:00", endsAt: "11:00:00" };
    const sunday = { ...rules, exceptions: [extra] };
    expect(doctorDayOf(sunday, "d", "2027-01-03")).toMatchObject({
      workingHours: [range(h(10), h(11))],
      isOnLeave: false,
    });
  });
});
