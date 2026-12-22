import type { ClinicHoursBlock } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { formatShortTimeOfDay } from "../../lib/format";
import {
  clockOf,
  isOutside,
  isValidRange,
  percentOf,
  positionOf,
  type Span,
  ticksOf,
  type WeekBlock,
} from "../../lib/timeline";
import { cn } from "../../lib/utils";

const percent = (p: number) => `${p}%`;

const style = (p: { left: number; width: number }) => ({
  left: percent(p.left),
  width: percent(p.width),
});

/** One doctor block: indigo inside the clinic's hours, hatched amber outside, a red sliver if invalid. */
function Bar({ block, outside, span }: { block: WeekBlock; outside: boolean; span: Span }) {
  const position = positionOf(block, span);
  if (!isValidRange(block)) {
    return (
      <span
        className="absolute inset-y-1.5 w-0.75 rounded-full bg-error"
        style={{ left: percent(position.left) }}
      />
    );
  }
  const label = [block.start, block.end]
    .map((time) => formatShortTimeOfDay(Number(time.slice(0, 2)) * 60 + Number(time.slice(3))))
    .join(" – ");
  return (
    <span
      className={cn(
        "@container absolute inset-y-2 flex items-center overflow-hidden rounded-sm",
        outside ? "hatch-warning border border-warning" : "bg-primary",
      )}
      style={style(position)}
    >
      <span
        className={cn(
          "hidden whitespace-nowrap px-gutter-sm text-label-sm tabular @min-[7rem]:inline",
          outside ? "text-on-warning-container" : "text-on-primary",
        )}
      >
        {label}
      </span>
    </span>
  );
}

type TimelineTrackProps = {
  blocks: readonly WeekBlock[];
  openings: readonly ClinicHoursBlock[];
  hours: readonly ClinicHoursBlock[];
  span: Span;
};

/** One day drawn on the axis: the clinic's opening as a band, the doctor's blocks over it. */
export function TimelineTrack({ blocks, openings, hours, span }: TimelineTrackProps) {
  const { t } = useTranslation("common");
  return (
    <span className="relative block h-11 overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest">
      {ticksOf(span, 60)
        .slice(1, -1)
        .map((tick) => (
          <span
            key={clockOf(tick)}
            className="absolute inset-y-0 w-px bg-surface-container-low"
            style={{ left: percent(percentOf(tick, span)) }}
          />
        ))}
      {openings.map((o) => (
        <span
          key={o.opensAt}
          className="absolute inset-y-1 rounded-md border border-dashed border-primary/30 bg-primary-container"
          style={style(positionOf({ start: o.opensAt, end: o.closesAt }, span))}
        />
      ))}
      {openings.length === 0 ? (
        <span className="hatch-closed absolute inset-0 flex items-center justify-center text-label-sm text-on-surface-variant">
          {t("week.clinicClosedShort")}
        </span>
      ) : null}
      {blocks.map((block, i) => (
        <Bar
          // biome-ignore lint/suspicious/noArrayIndexKey: blocks have no id; the bar holds no state
          key={i}
          block={block}
          outside={isOutside(block, hours)}
          span={span}
        />
      ))}
    </span>
  );
}
