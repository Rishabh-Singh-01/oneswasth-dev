import { type ClinicHoursBlock, WEEKDAYS } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { formatDuration, formatShortTimeOfDay } from "../../lib/format";
import { axisSpan, percentOf, ticksOf, totalMinutes, type WeekBlock } from "../../lib/timeline";
import { cn } from "../../lib/utils";
import { TimelineRow } from "./TimelineRow";

type ScheduleTimelineProps = {
  rows: WeekBlock[];
  /** The clinic's opening hours. */
  hours: readonly ClinicHoursBlock[];
  /** Without it the timeline is read-only. */
  onChange?: (rows: WeekBlock[]) => void;
  /** An issue from validating the rows, by row index; that day's editor is open. */
  problem?: { index: number; message: string } | undefined;
  /** The day whose editor the user opened. */
  openDay: number | null;
  onOpenDay: (weekday: number | null) => void;
};

/** Labels every two hours above the tracks. */
function Axis({ span }: { span: ReturnType<typeof axisSpan> }) {
  return (
    <div aria-hidden="true" className="tl-grid px-gutter-xl pb-gutter-sm">
      <span />
      <span className="@container relative block h-4">
        {ticksOf(span, 120).map((tick, i) => (
          <span
            key={tick}
            className={cn(
              "absolute -translate-x-1/2 whitespace-nowrap text-eyebrow font-normal tracking-normal text-on-surface-variant tabular",
              i % 2 === 1 && "@max-[20rem]:hidden",
            )}
            style={{ left: `${percentOf(tick, span)}%` }}
          >
            {formatShortTimeOfDay(tick)}
          </span>
        ))}
      </span>
      <span />
    </div>
  );
}

function Legend({ total }: { total: number }) {
  const { t } = useTranslation("common");
  const items = [
    ["border border-dashed border-primary/40 bg-primary-container", t("week.legendOpen")],
    ["bg-primary", t("week.legendBlock")],
    ["hatch-warning border border-warning", t("week.legendOutside")],
  ] as const;
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-gutter-sm border-t border-outline-variant px-gutter-xl py-3.5">
      {items.map(([swatch, label]) => (
        <span key={label} className="inline-flex items-center gap-gutter-sm text-label-sm">
          <span aria-hidden="true" className={`h-2.5 w-4.5 rounded-sm ${swatch}`} />
          <span className="text-on-surface-variant">{label}</span>
        </span>
      ))}
      <span className="ml-auto font-label text-label-lg tabular">
        {t("week.weekTotal", { duration: formatDuration(total) })}
      </span>
    </div>
  );
}

/**
 * A week drawn as a time grid, so "outside the clinic's hours" is seen, not read. Each day is a
 * button that opens its editor.
 */
export function ScheduleTimeline({
  rows,
  hours,
  onChange,
  problem,
  openDay,
  onOpenDay,
}: ScheduleTimelineProps) {
  const span = axisSpan([...rows, ...hours.map((h) => ({ start: h.opensAt, end: h.closesAt }))]);
  const problemDay = problem ? rows[problem.index]?.weekday : undefined;
  return (
    <div className="flex flex-col pt-gutter-lg">
      <Axis span={span} />
      {WEEKDAYS.map((weekday) => (
        <TimelineRow
          key={weekday}
          weekday={weekday}
          rows={rows}
          hours={hours}
          span={span}
          problem={problem}
          onChange={onChange}
          open={openDay === weekday || problemDay === weekday}
          onToggle={() => onOpenDay(openDay === weekday ? null : weekday)}
          onClose={() => onOpenDay(null)}
        />
      ))}
      <Legend total={totalMinutes(rows)} />
    </div>
  );
}
