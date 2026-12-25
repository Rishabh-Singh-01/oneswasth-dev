import type { DoctorDateException } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import type { SpecialDay } from "../../components/special-days/special-day";

/** ISO weekday of a calendar day: Monday = 1 … Sunday = 7. */
const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay() || 7;

/**
 * A doctor's leave and special days as they read on screen. Hours on a weekday without a weekly
 * schedule are an additional working day.
 */
export function useLeaveRows(blocks: readonly { weekday: number }[]) {
  const { t } = useTranslation("staff");
  const kindOf = ({ kind, date }: DoctorDateException) => {
    if (kind === "unavailable") {
      return "leave.kinds.unavailable";
    }
    return blocks.some((b) => b.weekday === weekdayOf(date))
      ? "leave.kinds.modified_hours"
      : "leave.kinds.additional";
  };
  return (items: readonly DoctorDateException[]): SpecialDay[] =>
    items.map((d) => ({
      id: d.id,
      date: d.date,
      kindLabel: t(kindOf(d)),
      tone: d.kind === "unavailable" ? "error" : "info",
      from: d.startsAt,
      to: d.endsAt,
      note: d.note,
    }));
}
