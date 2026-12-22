import { type ClinicHoursBlock, MAX_BLOCKS_PER_DAY } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { formatShortTimeOfDay, formatWeekday } from "../../lib/format";
import { copyToWeekdays, fillDay, isOutside, nextBlock, type WeekBlock } from "../../lib/timeline";
import { validationKey } from "../field-error";
import { TimeSelect } from "../TimeSelect";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { IconButton } from "../ui/icon-button";

const MORNING = { start: "09:00", end: "13:00" };
const EVENING = { start: "17:00", end: "21:00" };

const shortRange = (start: string, end: string) =>
  [start, end]
    .map((t) => formatShortTimeOfDay(Number(t.slice(0, 2)) * 60 + Number(t.slice(3))))
    .join(" – ");

export type DayEditorProps = {
  weekday: number;
  /** The whole week; this editor changes only this day (except "Copy to Mon–Fri"). */
  rows: WeekBlock[];
  hours: readonly ClinicHoursBlock[];
  onChange: (rows: WeekBlock[]) => void;
  /** An issue from validating the rows, by row index. */
  problem?: { index: number; message: string } | undefined;
  onDone: () => void;
};

type LineProps = Omit<DayEditorProps, "onDone"> & { row: WeekBlock; index: number; n: number };

/** One block: start and end, delete, and the warning or problem that applies. */
function BlockLine({ weekday, rows, hours, onChange, problem, row, index, n }: LineProps) {
  const { t } = useTranslation(["common", "clinic"]);
  const day = formatWeekday(weekday);
  const field = (which: "starts" | "ends") =>
    t("week.blockField", { day, n: n + 1, field: t(`week.${which}`) });
  const set = (patch: Partial<WeekBlock>) =>
    onChange(rows.map((r, j) => (j === index ? { ...r, ...patch } : r)));
  return (
    <div className="flex flex-col gap-gutter-xs">
      <div className="flex flex-wrap items-center gap-gutter-sm">
        <TimeSelect value={row.start} label={field("starts")} onChange={(v) => set({ start: v })} />
        <span aria-hidden="true" className="text-body-sm text-on-surface-variant">
          {t("week.to")}
        </span>
        <TimeSelect value={row.end} label={field("ends")} onChange={(v) => set({ end: v })} />
        <IconButton
          icon="delete"
          size="sm"
          label={t("week.removeBlock")}
          onClick={() => onChange(rows.filter((_, i) => i !== index))}
        />
        {isOutside(row, hours) ? (
          <Badge variant="warning" dot>
            {t("week.outsideHours")}
          </Badge>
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

function QuickFill({ weekday, rows, hours, onChange, onDone }: DayEditorProps) {
  const { t } = useTranslation("common");
  const openings = hours
    .filter((h) => h.weekday === weekday)
    .map((h) => ({ start: h.opensAt, end: h.closesAt }));
  const fill = (ranges: (typeof openings)[number][]) => onChange(fillDay(rows, weekday, ranges));
  const quick = [
    { label: t("week.morning"), ranges: [MORNING] },
    { label: t("week.evening"), ranges: [EVENING] },
    { label: t("week.matchClinic"), ranges: openings },
  ];
  return (
    <>
      <span aria-hidden="true" className="h-5 w-px bg-outline-variant" />
      <span className="text-body-sm text-on-surface-variant">{t("week.quickFill")}</span>
      {quick.map((q) => (
        <Button
          key={q.label}
          variant="ghost"
          size="xs"
          disabled={q.ranges.length === 0}
          onClick={() => fill(q.ranges)}
        >
          {q.label}
        </Button>
      ))}
      <span aria-hidden="true" className="h-5 w-px bg-outline-variant" />
      <Button variant="ghost" size="xs" onClick={() => onChange(copyToWeekdays(rows, weekday))}>
        {t("week.copyWeekdays")}
      </Button>
      <Button variant="danger-ghost" size="xs" onClick={() => fill([])}>
        {t("week.clearDay")}
      </Button>
      <Button variant="secondary" size="xs" className="ml-auto" onClick={onDone}>
        {t("week.done")}
      </Button>
    </>
  );
}

/** The editor that opens under a day's row. */
export function TimelineDayEditor(props: DayEditorProps) {
  const { weekday, rows, hours, onChange } = props;
  const { t } = useTranslation("common");
  const day = rows.map((row, index) => ({ row, index })).filter((x) => x.row.weekday === weekday);
  const openings = hours.filter((h) => h.weekday === weekday);
  const next = nextBlock(day.map((x) => x.row));
  return (
    <div className="flex flex-col gap-gutter-md border-t border-outline-variant bg-surface-container-low p-gutter-xl">
      <p className="font-title text-title-sm">
        {formatWeekday(weekday)}
        <span className="text-body-sm font-normal text-on-surface-variant">
          {" · "}
          {openings.length
            ? t("week.clinicOpen", {
                times: openings.map((o) => shortRange(o.opensAt, o.closesAt)).join(", "),
              })
            : t("week.clinicClosed")}
        </span>
      </p>
      {day.length === 0 ? (
        <p className="text-body-sm text-on-surface-variant">{t("week.noBlocks")}</p>
      ) : (
        day.map(({ row, index }, n) => (
          <BlockLine key={index} {...props} row={row} index={index} n={n} />
        ))
      )}
      <div className="mt-gutter-xs flex flex-wrap items-center gap-gutter-sm">
        <Button
          variant="secondary"
          size="xs"
          leadingIcon="add"
          disabled={!next}
          onClick={() => next && onChange(fillDay(rows, weekday, [...day.map((x) => x.row), next]))}
        >
          {t("week.addBlock", { count: MAX_BLOCKS_PER_DAY - day.length })}
        </Button>
        <QuickFill {...props} />
      </div>
    </div>
  );
}
