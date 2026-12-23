import type { ClinicHoursBlock } from "@oneswasth/shared";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { formatDuration, formatTimeOfDay, formatWeekday } from "../../lib/format";
import { isOutside, isValidRange, type Span, totalMinutes } from "../../lib/timeline";
import { cn } from "../../lib/utils";
import { type DayEditorProps, TimelineDayEditor } from "./TimelineDayEditor";
import { TimelineTrack } from "./TimelineTrack";

export type TimelineRowProps = Omit<DayEditorProps, "onDone" | "onChange"> & {
  span: Span;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  /** Without it the row is read-only. */
  onChange?: DayEditorProps["onChange"] | undefined;
};

/** What the row's button is called: the day and everything its track shows. */
function useRowName(weekday: number, rows: DayEditorProps["rows"], hours: ClinicHoursBlock[]) {
  const { t } = useTranslation("common");
  const blocks = rows.filter((r) => r.weekday === weekday);
  const parts = blocks.length
    ? blocks.map((b) =>
        t("week.range", { from: formatTimeOfDay(b.start), to: formatTimeOfDay(b.end) }),
      )
    : [t("week.offLower")];
  if (blocks.some((b) => isOutside(b, hours))) {
    parts.push(t("week.outsideLabel"));
  }
  if (!hours.some((h) => h.weekday === weekday)) {
    parts.push(t("week.clinicClosed"));
  }
  return `${formatWeekday(weekday)}: ${parts.join(", ")}`;
}

/** One day: a button that draws the day and opens its editor below. */
export function TimelineRow({ span, open, onToggle, onClose, onChange, ...day }: TimelineRowProps) {
  const { t } = useTranslation("common");
  const { weekday, rows, hours } = day;
  const button = useRef<HTMLButtonElement>(null);
  const blocks = rows.filter((r) => r.weekday === weekday);
  const name = useRowName(weekday, rows, [...hours]);
  const flagged = blocks.some((b) => !isValidRange(b) || isOutside(b, hours));
  return (
    <div>
      <button
        ref={button}
        type="button"
        aria-label={name}
        aria-expanded={onChange ? open : undefined}
        disabled={!onChange}
        onClick={onToggle}
        className={cn(
          "tl-grid w-full border-t border-outline-variant px-gutter-xl py-1.5 text-left enabled:hover:bg-surface-container-low/50",
          open && "bg-surface-container-low",
        )}
      >
        <span className="inline-flex items-center gap-1.5 font-label text-label-lg">
          {formatWeekday(weekday, "short")}
          {flagged ? <span className="size-1.5 rounded-full bg-warning" /> : null}
        </span>
        <TimelineTrack
          blocks={blocks}
          openings={hours.filter((h) => h.weekday === weekday)}
          hours={hours}
          span={span}
        />
        <span className="text-right text-body-sm text-on-surface-variant tabular">
          {blocks.length ? formatDuration(totalMinutes(blocks)) : t("week.off")}
        </span>
      </button>
      {open && onChange ? (
        <TimelineDayEditor
          {...day}
          onChange={onChange}
          onDone={() => {
            onClose();
            button.current?.focus();
          }}
        />
      ) : null}
    </div>
  );
}
