import { formatPatientNumber, formatVisitNumber, type QueueVisit } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { minutesSince } from "../../lib/format";
import { useClinicTime } from "../auth";

/** How a visit's facts read on screen, in the user's language and the clinic's timezone. */
export function useVisitText() {
  const { t } = useTranslation(["queue", "patients"]);
  const { date, longDate, time } = useClinicTime();
  const ageGender = ({ patient }: QueueVisit, gender: "short" | "full") => {
    const years = patient.ageYears;
    const age = years === 0 ? t("patients:ageUnderOne") : t("patients:age", { count: years ?? 0 });
    const parts = [
      years === undefined ? undefined : age,
      patient.gender
        ? t(
            gender === "short"
              ? `queue:genderShort.${patient.gender}`
              : `patients:gender.${patient.gender}`,
          )
        : undefined,
    ];
    return parts.filter(Boolean).join(" · ");
  };
  const number = (v: QueueVisit) => formatVisitNumber(v.visitNumber);
  const join = (...parts: string[]) => parts.filter(Boolean).join(" · ");
  return {
    number,
    ageGender: (v: QueueVisit) => ageGender(v, "short"),
    facts: (v: QueueVisit) => join(ageGender(v, "short"), number(v)),
    patientFacts: (v: QueueVisit) =>
      join(ageGender(v, "full"), formatPatientNumber(v.patient.patientNumber)),
    /** `Walk-in`, or `Appt · 10:30 am`. */
    type: (v: QueueVisit) =>
      v.appointmentAt
        ? t("queue:type.appointmentAt", { time: time(v.appointmentAt) })
        : t(`queue:type.${v.type}`),
    time,
    date,
    longDate,
    minutes: (since: string, now: number) =>
      t("queue:minutes", { count: minutesSince(since, now) }),
  };
}
