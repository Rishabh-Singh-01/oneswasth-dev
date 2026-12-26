import type { FollowUpCounts } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { StatStrip } from "../../../components/StatStrip";

/** The numbers over reception's list, for the chosen doctor. */
export function FollowUpStats({ counts }: { counts: FollowUpCounts }) {
  const { t } = useTranslation("followUps");
  const shown = ["overdue", "dueToday", "nextSevenDays", "callsToMake"] as const;
  return (
    <StatStrip
      label={t("stats.label")}
      stats={shown.map((key) => ({
        label: t(`stats.${key}`),
        value: counts[key],
        tone: key === "overdue" && counts.overdue > 0 ? "error" : undefined,
      }))}
    />
  );
}
