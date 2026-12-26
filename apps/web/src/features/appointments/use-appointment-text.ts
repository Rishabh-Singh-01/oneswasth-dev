import { type Appointment, formatIndianMobile, formatPatientNumber } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { useClinicTime } from "../auth";

/** How an appointment's facts read on screen, in the clinic's timezone. */
export function useAppointmentText() {
  const { t } = useTranslation(["patients", "appointments"]);
  const clinic = useClinicTime();
  const age = ({ ageYears: years }: Appointment["patient"]) =>
    years === 0 ? t("patients:ageUnderOne") : t("patients:age", { count: years ?? 0 });
  return {
    ...clinic,
    when: (a: Appointment) => clinic.dateTime(a.startsAt),
    /** In a list over several days: `Today · 10:15 am`, `Mon 21 Dec · 7:30 pm`. */
    dayAndTime: ({ clinicDate, startsAt }: Appointment, today: string) =>
      clinicDate === today
        ? t("appointments:day.todayDate", { date: clinic.time(startsAt) })
        : `${clinic.day(clinicDate, today)} · ${clinic.time(startsAt)}`,
    /** How reception reaches them, else which patient it is. */
    contact: ({ patient }: Appointment) =>
      patient.mobileE164
        ? formatIndianMobile(patient.mobileE164)
        : formatPatientNumber(patient.patientNumber),
    facts: ({ patient }: Appointment) =>
      [
        patient.ageYears === undefined ? "" : age(patient),
        patient.gender ? t(`patients:gender.${patient.gender}`) : "",
        formatPatientNumber(patient.patientNumber),
      ]
        .filter(Boolean)
        .join(" · "),
  };
}
