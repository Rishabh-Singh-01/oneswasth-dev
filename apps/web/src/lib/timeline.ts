import {
  type ClinicHoursBlock,
  isOutsideClinicHours,
  MAX_BLOCKS_PER_DAY,
  minutesOf,
  WEEKDAYS,
} from "@oneswasth/shared";

/** One time block on an ISO weekday (1 = Monday). The array order is the order sent to the API. */
export type WeekBlock = { weekday: number; start: string; end: string };
type Range = Pick<WeekBlock, "start" | "end">;

/** The axis always covers at least 7 am to 10 pm. */
const AXIS_FROM = 7 * 60;
const AXIS_TO = 22 * 60;
const LAST_START = 23 * 60 + 45;
const LAST_END = 23 * 60 + 55;
const WEEKDAY_COPY: readonly number[] = [1, 2, 3, 4, 5];
const FIRST_BLOCK: Range = { start: "10:00", end: "14:00" };

export const clockOf = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export const isValidRange = (r: Range): boolean => minutesOf(r.end) > minutesOf(r.start);

/** A block outside the clinic's opening hours is allowed, but worth a warning. */
export const isOutside = (b: WeekBlock, hours: readonly ClinicHoursBlock[]): boolean =>
  isValidRange(b) &&
  isOutsideClinicHours({ weekday: b.weekday, startsAt: b.start, endsAt: b.end }, hours);

export type Span = { from: number; to: number };

/** The timeline's axis, widened to whole hours around any block or opening outside the usual day. */
export function axisSpan(ranges: readonly Range[]): Span {
  const times = ranges.flatMap((r) => [minutesOf(r.start), minutesOf(r.end)]);
  return {
    from: Math.floor(Math.min(AXIS_FROM, ...times) / 60) * 60,
    to: Math.ceil(Math.max(AXIS_TO, ...times) / 60) * 60,
  };
}

/** Where a time sits on the axis, in percent. */
export const percentOf = (minutes: number, span: Span): number =>
  ((minutes - span.from) / (span.to - span.from)) * 100;

/** Left edge and width of a range, in percent. */
export function positionOf(range: Range, span: Span): { left: number; width: number } {
  const left = percentOf(minutesOf(range.start), span);
  return { left, width: percentOf(minutesOf(range.end), span) - left };
}

/** Every `step` minutes from the start of the axis to its end. */
export function ticksOf(span: Span, step: number): number[] {
  const ticks: number[] = [];
  for (let t = span.from; t <= span.to; t += step) {
    ticks.push(t);
  }
  return ticks;
}

/** Minutes covered by the valid blocks. */
export const totalMinutes = (ranges: readonly Range[]): number =>
  ranges.filter(isValidRange).reduce((sum, r) => sum + minutesOf(r.end) - minutesOf(r.start), 0);

const byWeekday = (rows: WeekBlock[]) => rows.sort((a, b) => a.weekday - b.weekday);

/** The week with one day's blocks replaced. */
export function fillDay(
  rows: readonly WeekBlock[],
  weekday: number,
  ranges: readonly Range[],
): WeekBlock[] {
  return byWeekday([
    ...rows.filter((r) => r.weekday !== weekday),
    ...ranges.map(({ start, end }) => ({ weekday, start, end })),
  ]);
}

/** The week with Monday to Friday made the same as `weekday`. */
export function copyToWeekdays(rows: readonly WeekBlock[], weekday: number): WeekBlock[] {
  const source = rows.filter((r) => r.weekday === weekday);
  return byWeekday([
    ...rows.filter((r) => !WEEKDAY_COPY.includes(r.weekday)),
    ...WEEKDAY_COPY.flatMap((day) => source.map((r) => ({ ...r, weekday: day }))),
  ]);
}

/** The block "Add block" would add: after the day's last one. `null` when there is no room. */
export function nextBlock(day: readonly WeekBlock[]): Range | null {
  const last = day.at(-1);
  if (!last) {
    return FIRST_BLOCK;
  }
  const start = minutesOf(last.end);
  if (day.length >= MAX_BLOCKS_PER_DAY || start >= LAST_START) {
    return null;
  }
  return { start: clockOf(start), end: clockOf(Math.min(start + 60, LAST_END)) };
}

/** The days, with the blocks of each and where each block sits in `rows`. */
export function daysOf(rows: readonly WeekBlock[]) {
  return WEEKDAYS.map((weekday) => ({
    weekday,
    blocks: rows.map((row, index) => ({ row, index })).filter((b) => b.row.weekday === weekday),
  }));
}
