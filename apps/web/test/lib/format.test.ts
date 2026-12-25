import { describe, expect, it } from "vitest";
import {
  formatClinicDate,
  formatClinicLongDate,
  formatClinicTime,
  formatTimeOfDay,
  formatWeekday,
  minutesSince,
} from "../../src/lib/format";

const IST = "Asia/Kolkata";

describe("formatClinicDate", () => {
  it("shows an instant as the clinic's day, not the UTC day", () => {
    // 20:00 UTC on 19 Dec is already 20 Dec, 01:30 in Kolkata
    expect(formatClinicDate("2026-12-19T20:00:00Z", IST, "en")).toBe("20 Dec 2026");
    expect(formatClinicDate("2026-12-19T20:00:00Z", "UTC", "en")).toBe("19 Dec 2026");
  });

  it("shows a calendar day (clinicDate) as is, whatever the timezone", () => {
    expect(formatClinicDate("2026-12-20", IST, "en")).toBe("20 Dec 2026");
    expect(formatClinicDate("2026-12-20", "America/Los_Angeles", "en")).toBe("20 Dec 2026");
  });

  it("follows the language", () => {
    expect(formatClinicDate("2026-12-20", IST, "hi")).toMatch(/२०|20/);
    expect(formatClinicDate("2026-12-20", IST, "hi")).not.toBe(
      formatClinicDate("2026-12-20", IST, "en"),
    );
  });
});

describe("formatClinicLongDate", () => {
  it("starts with the weekday", () => {
    expect(formatClinicLongDate("2026-12-18", IST, "en")).toBe("Friday, 18 Dec 2026");
  });
});

describe("formatClinicTime", () => {
  it("uses the clinic's timezone and a 12-hour clock", () => {
    expect(formatClinicTime("2026-12-20T10:15:00Z", IST, "en")).toBe("3:45 pm");
    expect(formatClinicTime("2026-12-20T10:15:00Z", "UTC", "en")).toBe("10:15 am");
  });
});

describe("formatTimeOfDay", () => {
  it.each([
    ["14:30", "2:30 pm"],
    ["09:00", "9:00 am"],
    ["00:00", "12:00 am"],
    ["12:00", "12:00 pm"],
  ])("%s -> %s", (input, want) => {
    expect(formatTimeOfDay(input, "en")).toBe(want);
  });
});

describe("formatWeekday", () => {
  it("maps ISO weekdays 1..7 from Monday", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((d) => formatWeekday(d, "long", "en"))).toEqual([
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ]);
    expect(formatWeekday(1, "short", "en")).toBe("Mon");
  });

  it("is localised", () => {
    expect(formatWeekday(1, "long", "hi")).toBe("सोमवार");
  });
});

describe("minutesSince", () => {
  it("is whole minutes, and never negative when a clock is behind", () => {
    const since = "2026-12-25T04:00:00Z";
    expect(minutesSince(since, Date.parse("2026-12-25T04:29:59Z"))).toBe(29);
    expect(minutesSince(since, Date.parse("2026-12-25T03:59:00Z"))).toBe(0);
  });
});
