import { useTranslation } from "react-i18next";
import { formatTimeOfDay, formatWeekday } from "../lib/format";
import { validationKey } from "./field-error";
import { Button } from "./ui/button";
import { Icon } from "./ui/icon";
import { IconButton } from "./ui/icon-button";
import { Select } from "./ui/select";

/** One time block on an ISO weekday (1 = Monday). The array order is the order sent to the API. */
export type WeekRow = { weekday: number; start: string; end: string };

const DAYS = [1, 2, 3, 4, 5, 6, 7];
const MAX_PER_DAY = 3;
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
const OPTIONS = Array.from({ length: 96 }, (_, i) => clock(i * 15));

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

function TimeSelect({
  value,
  label,
  onChange,
}: {
  value: string;
  label: string;
  onChange: (v: string) => void;
}) {
  const options = OPTIONS.includes(value) ? OPTIONS : [...OPTIONS, value].sort();
  return (
    <Select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-32"
    >
      {options.map((o) => (
        <option key={o} value={o}>
          {formatTimeOfDay(o)}
        </option>
      ))}
    </Select>
  );
}

type DayProps = Pick<Props, "rows" | "onChange" | "kind" | "isOutside" | "problem"> & {
  weekday: number;
};

/** One weekday: an Open checkbox, and while open its time blocks (a split shift has several). */
function DayRow({ weekday, rows, onChange, kind, isOutside, problem }: DayProps) {
  const { t } = useTranslation(["common", "clinic"]);
  const [from, to] = COLUMNS[kind];
  const defaults = DEFAULT_BLOCK[kind];
  const name = formatWeekday(weekday);
  const day = rows.map((row, index) => ({ row, index })).filter((x) => x.row.weekday === weekday);
  const last = day.at(-1)?.row;
  const set = (i: number, patch: Partial<WeekRow>) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const canAdd =
    day.length > 0 && day.length < MAX_PER_DAY && last && minutesOf(last.end) < LAST_START;
  const field = (n: number, which: typeof from | typeof to) =>
    t("week.blockField", { day: name, n: n + 1, field: t(`week.${which}`) });

  return (
    <div className="flex flex-wrap items-start gap-gutter-lg py-gutter-md">
      <label className="flex w-40 items-center gap-gutter-sm pt-gutter-sm font-label text-label-lg">
        <input
          type="checkbox"
          checked={day.length > 0}
          aria-label={`${name}: ${t("week.open")}`}
          onChange={(e) =>
            onChange(
              e.target.checked
                ? [...rows, { weekday, ...defaults }]
                : rows.filter((r) => r.weekday !== weekday),
            )
          }
        />
        {name}
      </label>
      <div className="flex min-w-0 flex-1 flex-col gap-gutter-sm">
        {day.length === 0 ? (
          <p className="pt-gutter-sm text-body-md text-on-surface-variant">{t("week.closed")}</p>
        ) : null}
        {day.map(({ row, index }, n) => (
          <div key={index} className="flex flex-col gap-gutter-xs">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <TimeSelect
                value={row.start}
                label={field(n, from)}
                onChange={(v) => set(index, { start: v })}
              />
              <span aria-hidden="true">{"–"}</span>
              <TimeSelect
                value={row.end}
                label={field(n, to)}
                onChange={(v) => set(index, { end: v })}
              />
              <IconButton
                icon="delete"
                size="sm"
                label={t("week.removeBlock")}
                onClick={() => onChange(rows.filter((_, i) => i !== index))}
              />
              {isOutside?.(row) ? (
                <span className="flex items-center gap-gutter-xs text-body-sm text-on-warning-container">
                  <Icon name="warning" size="sm" />
                  {t("week.outsideHours")}
                </span>
              ) : null}
            </div>
            {problem?.index === index ? (
              <p role="alert" className="text-body-sm text-error">
                {t(validationKey(problem.message))}
              </p>
            ) : null}
          </div>
        ))}
        {canAdd ? (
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
            {t("week.addBlock")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** A weekly editor: per day either closed, or up to three time blocks (a split shift). */
export function WeekEditor(props: Props) {
  return (
    <div className="flex flex-col divide-y divide-outline-variant">
      {DAYS.map((weekday) => (
        <DayRow key={weekday} weekday={weekday} {...props} />
      ))}
    </div>
  );
}
