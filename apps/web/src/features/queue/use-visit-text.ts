import {
  DEFAULT_TIMEZONE,
  formatPatientNumber,
  formatVisitNumber,
  type QueueVisit,
} from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { formatClinicDate, formatClinicDateWithDay, formatClinicTime } from "../../lib/format";
import { useMe } from "../auth";
import { minutesSince } from "./board";

/** How a visit's facts read on screen, in the user's language and the clinic's timezone. */
export function useVisitText() {
  const { t } = useTranslation(["queue", "patients"]);
  const timezone = useMe().data?.clinic.timezone ?? DEFAULT_TIMEZONE;
  const ageGender = ({ patient }: QueueVisit) => {
    const years = patient.ageYears;
    const age = years === 0 ? t("patients:ageUnderOne") : t("patients:age", { count: years ?? 0 });
    const parts = [
      years === undefined ? undefined : age,
      patient.gender ? t(`patients:gender.${patient.gender}`) : undefined,
    ];
    return parts.filter(Boolean).join(" · ");
  };
  const number = (v: QueueVisit) => formatVisitNumber(v.visitNumber);
  const join = (...parts: string[]) => parts.filter(Boolean).join(" · ");
  return {
    number,
    ageGender,
    facts: (v: QueueVisit) => join(ageGender(v), number(v)),
    patientFacts: (v: QueueVisit) =>
      join(ageGender(v), formatPatientNumber(v.patient.patientNumber)),
    time: (instant: string) => formatClinicTime(instant, timezone),
    date: (day: string) => formatClinicDate(day, timezone),
    dateWithDay: (day: string) => formatClinicDateWithDay(day, timezone),
    minutes: (since: string, now: number) =>
      t("queue:minutes", { count: minutesSince(since, now) }),
  };
}
