import { z } from "zod";

/** ISO weekday: Monday = 1 … Sunday = 7 (matches Postgres `extract(isodow …)`). */
export const Weekday = z.number().int().min(1).max(7);
export type Weekday = z.infer<typeof Weekday>;

export const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];

/** Granularity of every schedule time, in minutes. */
export const TIME_STEP_MINUTES = 5;

/** 24-hour `HH:MM` in 5-minute steps. */
export const TimeOfDay = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .refine((t) => minutesOf(t) % TIME_STEP_MINUTES === 0, { message: "time_step" });
export type TimeOfDay = z.infer<typeof TimeOfDay>;

/** `"14:30"` → 870. */
export function minutesOf(time: string): number {
  const [h = "0", m = "0"] = time.split(":");
  return Number(h) * 60 + Number(m);
}

/** The timezone of a clinic that did not choose one. */
export const DEFAULT_TIMEZONE = "Asia/Kolkata";

/** A calendar day, `YYYY-MM-DD`, that really exists. Not in year 0, which Postgres does not have. */
export const ClinicDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (d) => {
      const t = new Date(`${d}T00:00:00Z`);
      return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(d) && d >= "0001";
    },
    { message: "invalid_date" },
  );
export type ClinicDate = z.infer<typeof ClinicDate>;

/** The calendar day `days` after `date` (before it, when negative). */
export const addDays = (date: ClinicDate, days: number): ClinicDate =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export const MAX_BLOCKS_PER_DAY = 6;

type Range = { weekday: number; start: string; end: string };

/** Reasons a week of blocks is invalid; `null` when it is fine. `index` points into the input. */
function findBlockProblem(
  ranges: readonly Range[],
): { index: number; message: "end_before_start" | "overlap" | "too_many_blocks" } | null {
  const byDay = new Map<number, { index: number; from: number; to: number }[]>();
  for (const [index, r] of ranges.entries()) {
    const from = minutesOf(r.start);
    const to = minutesOf(r.end);
    if (from >= to) {
      return { index, message: "end_before_start" };
    }
    const day = byDay.get(r.weekday) ?? [];
    day.push({ index, from, to });
    byDay.set(r.weekday, day);
  }
  for (const day of byDay.values()) {
    if (day.length > MAX_BLOCKS_PER_DAY) {
      return { index: day[MAX_BLOCKS_PER_DAY]?.index ?? 0, message: "too_many_blocks" };
    }
    const sorted = [...day].sort((a, b) => a.from - b.from);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const cur = sorted[i];
      if (prev && cur && cur.from < prev.to) {
        return { index: cur.index, message: "overlap" };
      }
    }
  }
  return null;
}

function weekOf<T extends z.ZodType>(block: T, toRange: (b: z.infer<T>) => Range) {
  return z
    .array(block)
    .max(WEEKDAYS.length * MAX_BLOCKS_PER_DAY)
    .superRefine((blocks, ctx) => {
      const problem = findBlockProblem(blocks.map(toRange));
      if (problem) {
        ctx.addIssue({ code: "custom", path: [problem.index], message: problem.message });
      }
    });
}

/** One opening interval of the clinic on a weekday. Several per day = a split shift. */
export const ClinicHoursBlock = z.strictObject({
  weekday: Weekday,
  opensAt: TimeOfDay,
  closesAt: TimeOfDay,
});
export type ClinicHoursBlock = z.infer<typeof ClinicHoursBlock>;

/** One working interval of a doctor on a weekday. */
export const DoctorScheduleBlock = z.strictObject({
  weekday: Weekday,
  startsAt: TimeOfDay,
  endsAt: TimeOfDay,
});
export type DoctorScheduleBlock = z.infer<typeof DoctorScheduleBlock>;

/** The whole clinic week. A weekday without a block is a closed day. */
export const WeeklyHours = weekOf(ClinicHoursBlock, (b) => ({
  weekday: b.weekday,
  start: b.opensAt,
  end: b.closesAt,
}));
export type WeeklyHours = z.infer<typeof WeeklyHours>;

/** The whole weekly schedule of one doctor. */
export const WeeklyBlocks = weekOf(DoctorScheduleBlock, (b) => ({
  weekday: b.weekday,
  start: b.startsAt,
  end: b.endsAt,
}));
export type WeeklyBlocks = z.infer<typeof WeeklyBlocks>;

/** True when `block` is not fully inside one of the clinic's opening intervals that day (UI warning only). */
export function isOutsideClinicHours(
  block: DoctorScheduleBlock,
  hours: readonly ClinicHoursBlock[],
): boolean {
  const from = minutesOf(block.startsAt);
  const to = minutesOf(block.endsAt);
  return !hours.some(
    (h) =>
      h.weekday === block.weekday && minutesOf(h.opensAt) <= from && to <= minutesOf(h.closesAt),
  );
}
