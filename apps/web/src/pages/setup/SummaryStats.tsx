import { useTranslation } from "react-i18next";
import { StatStrip } from "../../components/StatStrip";
import {
  progressOf,
  useClinic,
  useDateExceptions,
  useHours,
  useSetup,
} from "../../features/clinic";
import { useDoctors, useReceptionists } from "../../features/staff";
import { formatClinicDate, formatDuration } from "../../lib/format";
import { totalMinutes } from "../../lib/timeline";

const NONE = "—";

function useStaffStats() {
  const { t } = useTranslation("clinic");
  const doctors = useDoctors().data?.items.filter((d) => d.status === "active");
  const desk = useReceptionists().data?.items.filter((r) => r.status === "active");
  const scheduled = () => {
    if (!doctors?.length) {
      return undefined;
    }
    const count = doctors.filter((d) => d.weeklyBlockCount > 0).length;
    return count === doctors.length
      ? t("setup.stats.allScheduled")
      : t("setup.stats.withSchedule", { count });
  };
  return [
    {
      label: t("setup.stats.doctors"),
      value: doctors?.length ?? NONE,
      sub: scheduled(),
    },
    { label: t("setup.stats.receptionist"), value: desk?.length ?? NONE, sub: desk?.[0]?.fullName },
  ];
}

function useCalendarStats(timezone: string) {
  const { t } = useTranslation("clinic");
  const hours = useHours().data;
  const exceptions = useDateExceptions().data;
  const next = exceptions?.items[0];
  const open = hours?.weekly.map((b) => ({ start: b.opensAt, end: b.closesAt }));
  return [
    {
      label: t("setup.stats.openWeek"),
      value: open ? formatDuration(totalMinutes(open)) : NONE,
    },
    {
      label: t("setup.stats.nextHoliday"),
      value: next && timezone ? formatClinicDate(next.date, timezone) : NONE,
      sub: next?.note ?? (exceptions && !next ? t("setup.stats.noHoliday") : undefined),
    },
  ];
}

/** The clinic in numbers. The page gathers them: features may not import each other. */
export function SummaryStats() {
  const { t } = useTranslation("clinic");
  const setup = useSetup().data;
  const staff = useStaffStats();
  const timezone = useClinic().data?.timezone;
  const calendar = useCalendarStats(timezone ?? "");
  if (!setup) {
    return null;
  }
  const { done, total } = progressOf(setup);
  return (
    <StatStrip
      label={t("setup.stats.label")}
      stats={[...staff, ...calendar]}
      progress={{ label: t("setup.progressLabel"), done, total }}
    />
  );
}
