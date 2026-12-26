import i18n from "i18next";

/** DOM-DATE-1: every date and time shown to a user goes through here, in the clinic's timezone. */

const LOCALES = { en: "en-IN", hi: "hi-IN" } as const;
const localeOf = (lng: string | undefined): string =>
  LOCALES[(lng ?? i18n.language) as keyof typeof LOCALES] ?? LOCALES.en;

const CALENDAR_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * `20 Dec 2026`. A calendar day (`clinicDate`, `YYYY-MM-DD`) has no timezone and is shown as is;
 * an instant (ISO 8601 UTC) is shown as the clinic's day.
 */
export function formatClinicDate(value: string | Date, timeZone: string, lng?: string): string {
  const day = typeof value === "string" ? CALENDAR_DAY.exec(value) : null;
  const [date, zone] = day
    ? [new Date(Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3]))), "UTC"]
    : [new Date(value), timeZone];
  return new Intl.DateTimeFormat(localeOf(lng), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: zone,
  }).format(date);
}

/** `Fri`, or `Friday` for `style: "long"`: the weekday of a calendar day or an instant, in the clinic's zone. */
export function formatClinicWeekday(
  value: string | Date,
  timeZone: string,
  style: "long" | "short" = "short",
  lng?: string,
): string {
  const day = typeof value === "string" ? CALENDAR_DAY.exec(value) : null;
  const [date, zone] = day
    ? [new Date(Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3]))), "UTC"]
    : [new Date(value), timeZone];
  return new Intl.DateTimeFormat(localeOf(lng), { weekday: style, timeZone: zone }).format(date);
}

/** `26 Jan 2027 (Tue)`. */
export function formatClinicDateWithDay(
  value: string | Date,
  timeZone: string,
  lng?: string,
): string {
  return `${formatClinicDate(value, timeZone, lng)} (${formatClinicWeekday(value, timeZone, "short", lng)})`;
}

/** `Fri 18 Dec 2026`; without the year where it is clear, `Fri 18 Dec`. */
export function formatClinicDay(
  value: string,
  timeZone: string,
  { withYear = true }: { withYear?: boolean } = {},
  lng?: string,
): string {
  const weekday = formatClinicWeekday(value, timeZone, "short", lng);
  if (withYear) {
    return `${weekday} ${formatClinicDate(value, timeZone, lng)}`;
  }
  const zone = CALENDAR_DAY.test(value) ? "UTC" : timeZone;
  const day = new Intl.DateTimeFormat(localeOf(lng), {
    day: "numeric",
    month: "short",
    timeZone: zone,
  }).format(new Date(value));
  return `${weekday} ${day}`;
}

/** `Friday, 18 Dec 2026`: the day a screen is about, in its command bar. */
export function formatClinicLongDate(value: string | Date, timeZone: string, lng?: string): string {
  return `${formatClinicWeekday(value, timeZone, "long", lng)}, ${formatClinicDate(value, timeZone, lng)}`;
}

/** `3:45 pm` for an instant, in the clinic's timezone. */
export function formatClinicTime(value: string | Date, timeZone: string, lng?: string): string {
  return new Intl.DateTimeFormat(localeOf(lng), {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  }).format(new Date(value));
}

/** A wall-clock time with no date (`"14:30"`, as stored for hours and schedules) as `2:30 pm`. */
export function formatTimeOfDay(hhmm: string, lng?: string): string {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return new Intl.DateTimeFormat(localeOf(lng), {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  }).format(new Date(Date.UTC(1970, 0, 1, h, m)));
}

/** `9 am` or `9:30 am`: the short form used on the schedule timeline. */
export function formatShortTimeOfDay(minutes: number, lng?: string): string {
  return new Intl.DateTimeFormat(localeOf(lng), {
    hour: "numeric",
    ...(minutes % 60 === 0 ? {} : { minute: "2-digit" }),
    hour12: true,
    timeZone: "UTC",
  }).format(new Date(Date.UTC(1970, 0, 1, 0, minutes)));
}

/** `6 h 30 min`, `6 h` or `30 min`. */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) {
    return i18n.t("common:duration.minutes", { m });
  }
  return m === 0
    ? i18n.t("common:duration.hours", { h })
    : i18n.t("common:duration.full", { h, m });
}

/** ISO weekday (1 = Monday … 7 = Sunday) as its name. */
export function formatWeekday(
  isoWeekday: number,
  style: "long" | "short" = "long",
  lng?: string,
): string {
  // 1 Jan 2024 was a Monday.
  return new Intl.DateTimeFormat(localeOf(lng), { weekday: style, timeZone: "UTC" }).format(
    new Date(Date.UTC(2024, 0, isoWeekday)),
  );
}

/** Whole minutes from `since` to `now` (ms), never negative. */
export const minutesSince = (since: string, now: number): number =>
  Math.max(0, Math.floor((now - Date.parse(since)) / 60_000));
