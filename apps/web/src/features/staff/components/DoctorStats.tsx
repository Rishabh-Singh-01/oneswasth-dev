import type { DoctorDetail } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { StatStrip } from "../../../components/StatStrip";
import { formatDuration, formatWeekday } from "../../../lib/format";
import { totalMinutes } from "../../../lib/timeline";
import { rowsOf } from "../use-doctor-draft";

/** `Mon–Fri` for a run of days, otherwise each day. */
function daysText(days: number[]): string | undefined {
  const [first, last] = [days[0], days.at(-1)];
  if (first === undefined || last === undefined) {
    return undefined;
  }
  if (days.length > 2 && last - first === days.length - 1) {
    return `${formatWeekday(first, "short")}–${formatWeekday(last, "short")}`;
  }
  return days.map((d) => formatWeekday(d, "short")).join(", ");
}

/** The saved facts about a doctor, and how complete their profile is. */
export function DoctorStats({ doctor }: { doctor: DoctorDetail }) {
  const { t } = useTranslation(["staff", "clinic"]);
  const rows = rowsOf(doctor);
  const days = [...new Set(rows.map((r) => r.weekday))].sort((a, b) => a - b);
  const parts = [doctor.specialization, doctor.registrationNumber, doctor.room, rows.length];
  return (
    <StatStrip
      label={t("staff:doctor.stats.label")}
      stats={[
        { label: t("staff:doctor.stats.weeklyHours"), value: formatDuration(totalMinutes(rows)) },
        { label: t("staff:doctor.stats.days"), value: days.length, sub: daysText(days) },
        {
          label: t("staff:doctor.slot"),
          value: t("staff:slotMinutes", { count: doctor.slotMinutes }),
        },
        { label: t("staff:doctor.room"), value: doctor.room ?? t("clinic:notSet") },
      ]}
      progress={{
        label: t("staff:doctor.stats.complete"),
        done: parts.filter(Boolean).length,
        total: parts.length,
      }}
    />
  );
}
