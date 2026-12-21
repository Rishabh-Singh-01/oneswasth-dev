import { MAX_BLOCKS_PER_DAY } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatTimeOfDay, formatWeekday } from "../lib/format";
import { cn } from "../lib/utils";
import { validationKey } from "./field-error";
import { TimeSelect } from "./TimeSelect";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { IconButton } from "./ui/icon-button";

/** One time block on an ISO weekday (1 = Monday). The array order is the order sent to the API. */
export type WeekRow = { weekday: number; start: string; end: string };

const DAYS = [1, 2, 3, 4, 5, 6, 7];
/** The clinic's hours stay simple (a split shift); a doctor's schedule may have the API's maximum. */
const MAX_PER_DAY = { hours: 3, schedule: MAX_BLOCKS_PER_DAY } as const;
const COLUMNS = { hours: ["opens", "closes"], schedule: ["starts", "ends"] } as const;
const DEFAULT_BLOCK = {
  hours: { start: "09:00", end: "18:00" },
  schedule: { start: "10:00", end: "14:00" },
} as const;
const LAST_START = 23 * 60 + 45;
const LAST_END = 23 * 60 + 55;

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

type Props = {
  rows: WeekRow[];
  onChange: (rows: WeekRow[]) => void;
  /** `hours` words the columns opens/closes, `schedule` starts/ends. */
  kind: "hours" | "schedule";
  /** Rows to flag as outside the clinic's hours (doctor schedule only). */
  isOutside?: (row: WeekRow) => boolean;
  /** An issue from validating the rows, by row index. */
  problem?: { index: number; message: string } | undefined;
};

type RowProps = Pick<Props, "rows" | "onChange" | "kind" | "isOutside" | "problem">;

/** One block: start and end selects, a delete button and, when it applies, a warning or the problem. */
function BlockRow({
  row,
  index,
  n,
  weekday,
  rows,
  onChange,
  kind,
  isOutside,
  problem,
}: RowProps & { row: WeekRow; index: number; n: number; weekday: number }) {
  const { t } = useTranslation(["common", "clinic"]);
  const [from, to] = COLUMNS[kind];
  const name = formatWeekday(weekday);
  const field = (which: typeof from | typeof to) =>
    t("week.blockField", { day: name, n: n + 1, field: t(`week.${which}`) });
  const set = (patch: Partial<WeekRow>) =>
    onChange(rows.map((r, j) => (j === index ? { ...r, ...patch } : r)));
  const outside = isOutside?.(row);
  return (
    <div className="flex flex-col gap-gutter-xs">
      <div className="flex flex-wrap items-center gap-gutter-sm">
        <TimeSelect value={row.start} label={field(from)} onChange={(v) => set({ start: v })} />
        <span aria-hidden="true" className="text-body-sm text-on-surface-variant">
          {t("week.to")}
        </span>
        <TimeSelect value={row.end} label={field(to)} onChange={(v) => set({ end: v })} />
        <IconButton
          icon="delete"
          size="sm"
          label={t("week.removeBlock")}
          onClick={() => onChange(rows.filter((_, i) => i !== index))}
        />
        {outside ? (
          <Badge variant="warning" icon="warning">
            {t("week.outsideHours")}
          </Badge>
        ) : null}
      </div>
      {outside ? (
        <p className="text-body-sm text-on-warning-container">
          {t("week.outsideNote", { day: name })}
        </p>
      ) : null}
      {problem?.index === index ? (
        <p role="alert" className="text-body-sm text-error">
          {t(validationKey(problem.message))}
        </p>
      ) : null}
    </div>
  );
}

type DayProps = RowProps & {
  weekday: number;
  /** The user asked to edit this day's blocks. */
  editing: boolean;
  onEdit: () => void;
};

/** The "Add block (n remaining)" button after the last block of a day. */
function AddBlock({
  weekday,
  rows,
  onChange,
  kind,
  count,
  last,
}: RowProps & { weekday: number; count: number; last: WeekRow }) {
  const { t } = useTranslation("common");
  const max = MAX_PER_DAY[kind];
  if (count >= max || minutesOf(last.end) >= LAST_START) {
    return null;
  }
  return (
    <Button
      variant="ghost"
      size="sm"
      leadingIcon="add"
      className="self-start"
      onClick={() => {
        const start = minutesOf(last.end);
        onChange([
          ...rows,
          { weekday, start: clock(start), end: clock(Math.min(start + 60, LAST_END)) },
        ]);
      }}
    >
      {t("week.addBlock", { count: max - count })}
    </Button>
  );
}

/** The Open (or Available) checkbox with the day's name. */
function DayToggle({
  weekday,
  open,
  kind,
  onToggle,
}: {
  weekday: number;
  open: boolean;
  kind: Props["kind"];
  onToggle: (open: boolean) => void;
}) {
  const { t } = useTranslation("common");
  const name = formatWeekday(weekday);
  const word = t(kind === "hours" ? "week.open" : "week.available");
  return (
    <label className="flex shrink-0 items-center justify-between gap-gutter-md pt-gutter-xs md:w-44">
      <span className="font-title text-title-md">{name}</span>
      <span className="inline-flex items-center gap-gutter-xs text-body-sm text-on-surface-variant">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={open}
          aria-label={`${name}: ${word}`}
          onChange={(e) => onToggle(e.target.checked)}
        />
        {word}
      </span>
    </label>
  );
}

/**
 * One weekday. An Open (or Available) checkbox, then either the day's blocks as one line with
 * "Edit blocks", or, while editing, a pair of selects per block (a split shift has several).
 */
function DayRow({ weekday, editing, onEdit, ...props }: DayProps) {
  const { t } = useTranslation("common");
  const { rows, onChange, kind, isOutside, problem } = props;
  const day = rows.map((row, index) => ({ row, index })).filter((x) => x.row.weekday === weekday);
  const last = day.at(-1)?.row;
  const open = day.length > 0;
  const hasOutside = day.some((x) => isOutside?.(x.row));
  const hasProblem = Boolean(problem && day.some((x) => x.index === problem.index));
  const expanded = open && (editing || hasOutside || hasProblem);
  const defaults = DEFAULT_BLOCK[kind];
  const summary = day
    .map(({ row }) => `${formatTimeOfDay(row.start)} – ${formatTimeOfDay(row.end)}`)
    .join(", ");
  const toggle = (on: boolean) => {
    if (on) {
      onChange([...rows, { weekday, ...defaults }]);
      onEdit();
    } else {
      onChange(rows.filter((r) => r.weekday !== weekday));
    }
  };

  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-gutter-md px-gutter-xl py-gutter-md md:flex-row md:items-start",
        !open && "bg-surface-container-low/40",
        hasOutside && "bg-warning-container/25",
      )}
    >
      <DayToggle weekday={weekday} open={open} kind={kind} onToggle={toggle} />
      <div className="flex min-w-0 flex-1 flex-col gap-gutter-sm">
        {open ? null : (
          <div>
            <Badge variant="neutral">
              {t(kind === "hours" ? "week.closed" : "week.notAvailable")}
            </Badge>
          </div>
        )}
        {open && !expanded ? (
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <span className="font-mono text-mono-sm tabular text-on-surface">{summary}</span>
            <Button variant="ghost" size="sm" onClick={onEdit}>
              {t("week.editBlocks")}
            </Button>
          </div>
        ) : null}
        {expanded
          ? day.map(({ row, index }, n) => (
              <BlockRow key={index} row={row} index={index} n={n} weekday={weekday} {...props} />
            ))
          : null}
        {expanded && last ? (
          <AddBlock weekday={weekday} count={day.length} last={last} {...props} />
        ) : null}
      </div>
    </div>
  );
}

/** A weekly editor: per day either closed, or up to a few time blocks (a split shift). */
export function WeekEditor(props: Props) {
  const [editing, setEditing] = useState<ReadonlySet<number>>(new Set());
  return (
    <div className="flex flex-col divide-y divide-outline-variant">
      {DAYS.map((weekday) => (
        <DayRow
          key={weekday}
          weekday={weekday}
          editing={editing.has(weekday)}
          onEdit={() => setEditing(new Set(editing).add(weekday))}
          {...props}
        />
      ))}
    </div>
  );
}
