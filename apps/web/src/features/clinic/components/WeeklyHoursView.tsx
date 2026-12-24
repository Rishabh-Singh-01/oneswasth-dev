import { type ClinicHoursResponse, WEEKDAYS } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Card, CardHeader, CardRow, CardTitle } from "../../../components/ui/card";
import { formatTimeOfDay, formatWeekday } from "../../../lib/format";
import { cn } from "../../../lib/utils";

/** Consecutive days with the same hours become one line (`Mon – Fri`). */
function groupDays(hours: ClinicHoursResponse) {
  const lines = WEEKDAYS.map((weekday) => ({
    weekday,
    text: hours.weekly
      .filter((b) => b.weekday === weekday)
      .map((b) => `${formatTimeOfDay(b.opensAt)} – ${formatTimeOfDay(b.closesAt)}`)
      .join(", "),
  }));
  const groups: { first: number; last: number; text: string }[] = [];
  for (const line of lines) {
    const prev = groups.at(-1);
    if (prev && prev.text === line.text && prev.last === line.weekday - 1) {
      prev.last = line.weekday;
    } else {
      groups.push({ first: line.weekday, last: line.weekday, text: line.text });
    }
  }
  return groups;
}

/** The weekly opening hours, read-only: one line per run of days with the same hours. */
export function WeeklyHoursView({ hours }: { hours: ClinicHoursResponse }) {
  const { t } = useTranslation(["clinic", "common"]);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("clinic:hours.weeklyTitle")}</CardTitle>
      </CardHeader>
      <dl>
        {groupDays(hours).map((g) => {
          const label =
            g.first === g.last
              ? formatWeekday(g.first)
              : `${formatWeekday(g.first, "short")} – ${formatWeekday(g.last, "short")}`;
          return (
            <CardRow key={g.first} className={cn(!g.text && "bg-surface-container-low/40")}>
              <dt className="font-title text-title-md">{label}</dt>
              <dd
                className={
                  g.text
                    ? "text-mono-sm tabular"
                    : "font-label text-label-sm text-on-surface-variant"
                }
              >
                {g.text || t("common:week.closed")}
              </dd>
            </CardRow>
          );
        })}
      </dl>
    </Card>
  );
}
