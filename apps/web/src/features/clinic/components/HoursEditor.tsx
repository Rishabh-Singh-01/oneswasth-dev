import { useTranslation } from "react-i18next";
import { validationKey } from "../../../components/field-error";
import { TimeSelect } from "../../../components/TimeSelect";
import { Button } from "../../../components/ui/button";
import { IconButton } from "../../../components/ui/icon-button";
import { Switch } from "../../../components/ui/switch";
import { formatWeekday } from "../../../lib/format";
import { daysOf, fillDay, nextBlock, type WeekBlock } from "../../../lib/timeline";
import { cn } from "../../../lib/utils";

/** The clinic's hours stay simple: a split shift, never more than three blocks. */
const MAX_PER_DAY = 3;
const OPENING = { start: "09:00", end: "18:00" };

type Problem = { index: number; message: string } | undefined;
type DayProps = {
  weekday: number;
  blocks: { row: WeekBlock; index: number }[];
  rows: WeekBlock[];
  onChange: (rows: WeekBlock[]) => void;
  problem: Problem;
};

function Block({
  weekday,
  rows,
  onChange,
  problem,
  row,
  index,
  n,
  removable,
}: Omit<DayProps, "blocks"> & { row: WeekBlock; index: number; n: number; removable: boolean }) {
  const { t } = useTranslation(["common", "clinic"]);
  const day = formatWeekday(weekday);
  const field = (which: "opens" | "closes") =>
    t("week.blockField", { day, n: n + 1, field: t(`week.${which}`) });
  const set = (patch: Partial<WeekBlock>) =>
    onChange(rows.map((r, j) => (j === index ? { ...r, ...patch } : r)));
  return (
    <div className="flex flex-col gap-gutter-xs">
      <div className="flex flex-wrap items-center gap-gutter-sm">
        <TimeSelect value={row.start} label={field("opens")} onChange={(v) => set({ start: v })} />
        <span aria-hidden="true" className="text-body-sm text-on-surface-variant">
          {t("week.to")}
        </span>
        <TimeSelect value={row.end} label={field("closes")} onChange={(v) => set({ end: v })} />
        {removable ? (
          <IconButton
            icon="delete"
            size="sm"
            label={t("week.removeBlock")}
            onClick={() => onChange(rows.filter((_, i) => i !== index))}
          />
        ) : null}
      </div>
      {problem?.index === index ? (
        <p role="alert" className="text-label-sm text-error">
          {t(validationKey(problem.message))}
        </p>
      ) : null}
    </div>
  );
}

/** One weekday as a row: its name, an Open switch, then the blocks inline. */
function Day({ weekday, blocks, rows, onChange, problem }: DayProps) {
  const { t } = useTranslation("common");
  const name = formatWeekday(weekday);
  const open = blocks.length > 0;
  const next = blocks.length < MAX_PER_DAY ? nextBlock(blocks.map((b) => b.row)) : null;
  return (
    <div
      data-testid={`day-${weekday}`}
      className={cn(
        "flex flex-wrap items-start gap-x-gutter-lg gap-y-gutter-sm px-gutter-xl py-gutter-md",
        !open && "bg-surface-container-low/40",
      )}
    >
      <div className="flex h-8.5 w-40 shrink-0 items-center justify-between gap-gutter-md">
        <span className="font-title text-title-sm">{name}</span>
        <Switch
          checked={open}
          aria-label={`${name}: ${t("week.open")}`}
          onChange={(e) => onChange(fillDay(rows, weekday, e.target.checked ? [OPENING] : []))}
        />
      </div>
      {open ? (
        <div className="flex min-w-0 grow basis-72 flex-wrap items-start gap-x-gutter-xl gap-y-gutter-sm">
          {blocks.map(({ row, index }, n) => (
            <Block
              key={index}
              weekday={weekday}
              rows={rows}
              onChange={onChange}
              problem={problem}
              row={row}
              index={index}
              n={n}
              removable={blocks.length > 1}
            />
          ))}
          {next ? (
            <Button
              variant="ghost"
              size="sm"
              leadingIcon="add"
              onClick={() => onChange(fillDay(rows, weekday, [...blocks.map((b) => b.row), next]))}
            >
              {t("week.addBlock", { count: MAX_PER_DAY - blocks.length })}
            </Button>
          ) : null}
        </div>
      ) : (
        <span className="flex h-8.5 items-center text-body-sm text-on-surface-variant">
          {t("week.closed")}
        </span>
      )}
    </div>
  );
}

/** The clinic's weekly opening hours, one row per day. */
export function HoursEditor({
  rows,
  onChange,
  problem,
}: Pick<DayProps, "rows" | "onChange" | "problem">) {
  return (
    <div className="flex flex-col divide-y divide-outline-variant">
      {daysOf(rows).map(({ weekday, blocks }) => (
        <Day
          key={weekday}
          weekday={weekday}
          blocks={blocks}
          rows={rows}
          onChange={onChange}
          problem={problem}
        />
      ))}
    </div>
  );
}
