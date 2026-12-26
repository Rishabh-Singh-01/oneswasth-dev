import type { FollowUp } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";

/** `54 yrs · M`, with what is known. */
export function useAgeGender() {
  const { t } = useTranslation(["patients", "queue"]);
  return ({ ageYears, gender }: FollowUp["patient"]): string => {
    const age = ageYears === 0 ? t("patients:ageUnderOne") : t("patients:age", { count: ageYears });
    return [
      ageYears === undefined ? undefined : age,
      gender ? t(`queue:genderShort.${gender}`) : undefined,
    ]
      .filter(Boolean)
      .join(" · ");
  };
}
