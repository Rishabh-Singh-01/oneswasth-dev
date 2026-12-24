import {
  DEFAULT_TIMEZONE,
  formatIndianMobile,
  formatPatientNumber,
  type PatientSummary,
} from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { formatClinicDate } from "../../lib/format";
import { useMe } from "../auth";

/** How a patient's facts read on screen, in the user's language and the clinic's timezone. */
export function usePatientText() {
  const { t } = useTranslation("patients");
  const timezone = useMe().data?.clinic.timezone ?? DEFAULT_TIMEZONE;
  const age = (p: PatientSummary) => {
    if (p.ageYears === undefined) {
      return undefined;
    }
    return p.ageYears === 0 ? t("ageUnderOne") : t("age", { count: p.ageYears });
  };
  const gender = (p: PatientSummary) => (p.gender ? t(`gender.${p.gender}`) : undefined);
  const mobile = (p: PatientSummary) =>
    p.mobileE164 ? formatIndianMobile(p.mobileE164) : undefined;
  const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(" · ");
  return {
    age,
    gender,
    mobile,
    number: (p: { patientNumber: number }) => formatPatientNumber(p.patientNumber),
    ageGender: (p: PatientSummary) => join(age(p), gender(p)),
    facts: (p: PatientSummary) => join(age(p), gender(p), mobile(p)),
    date: (value: string) => formatClinicDate(value, timezone),
  };
}
