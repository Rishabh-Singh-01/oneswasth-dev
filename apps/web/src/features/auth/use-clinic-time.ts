import { DEFAULT_TIMEZONE } from "@oneswasth/shared";
import {
  formatClinicDate,
  formatClinicDay,
  formatClinicLongDate,
  formatClinicTime,
} from "../../lib/format";
import { useMe } from "./use-me";

/** Dates and times in the user's language and the clinic's timezone (DOM-DATE-1). */
export function useClinicTime() {
  const timezone = useMe().data?.clinic.timezone ?? DEFAULT_TIMEZONE;
  const date = (value: string) => formatClinicDate(value, timezone);
  const time = (instant: string) => formatClinicTime(instant, timezone);
  const dateTime = (instant: string) => `${date(instant)}, ${time(instant)}`;
  return {
    date,
    time,
    dateTime,
    /** `Fri 18 Dec`, with the year when it is not the one of `today`. */
    day: (value: string, today: string) =>
      formatClinicDay(value, timezone, { withYear: value.slice(0, 4) !== today.slice(0, 4) }),
    longDate: (value: string) => formatClinicLongDate(value, timezone),
    /** Only the time on the clinic day itself; with the date when it was another day. */
    timeOn: (clinicDate: string, instant: string) =>
      date(instant) === date(clinicDate) ? time(instant) : dateTime(instant),
  };
}
