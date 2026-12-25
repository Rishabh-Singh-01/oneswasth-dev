import type { DateException } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import type { SpecialDay } from "../../components/special-days/special-day";

/** The clinic's holidays as they read on screen. */
export function useHolidayRows() {
  const { t } = useTranslation("clinic");
  return (items: readonly DateException[]): SpecialDay[] =>
    items.map((d) => ({
      id: d.id,
      date: d.date,
      kindLabel: t(`dateExceptionKinds.${d.kind}`),
      tone: d.kind === "closed" ? "error" : "info",
      from: d.opensAt,
      to: d.closesAt,
      note: d.note,
    }));
}
