import { DEFAULT_TIMEZONE } from "@oneswasth/shared";
import { formatClinicDate, formatClinicTime } from "../../lib/format";
import { useMe } from "../auth";

/** Dates and times of a visit, in the user's language and the clinic's timezone. */
export function useClinicTime() {
  const timezone = useMe().data?.clinic.timezone ?? DEFAULT_TIMEZONE;
  const date = (value: string) => formatClinicDate(value, timezone);
  const time = (instant: string) => formatClinicTime(instant, timezone);
  const dateTime = (instant: string) => `${date(instant)}, ${time(instant)}`;
  return {
    date,
    time,
    dateTime,
    /** Only the time on the visit's own day; with the date when it was another day. */
    timeOn: (clinicDate: string, instant: string) =>
      date(instant) === date(clinicDate) ? time(instant) : dateTime(instant),
  };
}
