import { describe, expect, it } from "vitest";
import {
  axisSpan,
  copyToWeekdays,
  daysOf,
  fillDay,
  isOutside,
  nextBlock,
  positionOf,
  ticksOf,
  totalMinutes,
  type WeekBlock,
} from "../../src/lib/timeline";

const block = (weekday: number, start: string, end: string): WeekBlock => ({ weekday, start, end });
const HOURS = [{ weekday: 1, opensAt: "09:00", closesAt: "18:00" }];

describe("axisSpan", () => {
  it("is 7 am to 10 pm unless something falls outside it, then widens to whole hours", () => {
    expect(axisSpan([])).toEqual({ from: 420, to: 1320 });
    expect(axisSpan([{ start: "10:00", end: "14:00" }])).toEqual({ from: 420, to: 1320 });
    expect(axisSpan([{ start: "05:30", end: "23:15" }])).toEqual({ from: 300, to: 1440 });
  });

  it("places a range in percent and marks every step", () => {
    const span = { from: 0, to: 600 };
    expect(positionOf({ start: "01:00", end: "04:00" }, span)).toEqual({ left: 10, width: 30 });
    expect(ticksOf(span, 120)).toEqual([0, 120, 240, 360, 480, 600]);
  });
});

describe("totals and warnings", () => {
  it("adds up the valid blocks only", () => {
    expect(
      totalMinutes([
        block(1, "10:00", "13:00"),
        block(1, "17:00", "17:30"),
        block(2, "16:00", "15:00"),
      ]),
    ).toBe(210);
  });

  it("outside: not inside an opening of that day; an invalid block is not also outside", () => {
    expect(isOutside(block(1, "09:00", "18:00"), HOURS)).toBe(false);
    expect(isOutside(block(1, "08:00", "10:00"), HOURS)).toBe(true);
    expect(isOutside(block(2, "10:00", "11:00"), HOURS)).toBe(true);
    expect(isOutside(block(2, "11:00", "10:00"), HOURS)).toBe(false);
  });
});

describe("editing a week", () => {
  const rows = [block(1, "10:00", "13:00"), block(3, "09:00", "12:00"), block(6, "10:00", "12:00")];

  it("fillDay replaces one day and keeps the weekday order", () => {
    expect(fillDay(rows, 3, [{ start: "17:00", end: "21:00" }])).toEqual([
      rows[0],
      block(3, "17:00", "21:00"),
      rows[2],
    ]);
    expect(fillDay(rows, 1, [])).toEqual([rows[1], rows[2]]);
  });

  it("copyToWeekdays makes Monday to Friday the same and leaves the weekend", () => {
    const out = copyToWeekdays(rows, 1);
    expect(out.map((r) => r.weekday)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(out.slice(0, 5).every((r) => r.start === "10:00" && r.end === "13:00")).toBe(true);
    expect(out.at(-1)).toEqual(rows[2]);
  });

  it("copying an empty day clears the weekdays", () => {
    expect(copyToWeekdays(rows, 2)).toEqual([rows[2]]);
  });

  it("nextBlock follows the last one, up to six a day and not past midnight", () => {
    expect(nextBlock([])).toEqual({ start: "10:00", end: "14:00" });
    expect(nextBlock([block(1, "10:00", "13:00")])).toEqual({ start: "13:00", end: "14:00" });
    expect(nextBlock([block(1, "10:00", "23:30")])).toEqual({ start: "23:30", end: "23:55" });
    expect(nextBlock([block(1, "10:00", "23:45")])).toBeNull();
    expect(nextBlock(Array.from({ length: 6 }, () => block(1, "10:00", "11:00")))).toBeNull();
  });

  it("daysOf keeps each block's place in the list", () => {
    expect(daysOf(rows)[2]).toEqual({ weekday: 3, blocks: [{ row: rows[1], index: 1 }] });
    expect(daysOf(rows)).toHaveLength(7);
  });
});
