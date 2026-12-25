import { addDays, ClinicDate } from "@oneswasth/shared";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { formatClinicDay } from "../lib/format";
import { Button } from "./ui/button";
import { IconButton } from "./ui/icon-button";

/** Goes through the days one by one; the day itself opens the calendar, to jump to another. */
export function DayNav({
  date,
  today,
  onChange,
}: {
  /** The day on screen, `YYYY-MM-DD`. */
  date: string;
  today: string;
  onChange: (date: string) => void;
}) {
  const { t } = useTranslation("appointments");
  const picker = useRef<HTMLInputElement>(null);
  const day = formatClinicDay(date, "UTC");
  const label = date === today ? t("day.todayDate", { date: day }) : day;
  const pick = (value: string) => {
    const next = ClinicDate.safeParse(value);
    if (next.success) {
      onChange(next.data);
    }
  };
  return (
    <div className="flex items-center gap-gutter-sm">
      <div className="relative inline-flex items-center gap-0.5 rounded-lg border border-outline-variant bg-surface-container-lowest p-0.5">
        <IconButton
          icon="chevron_left"
          size="sm"
          label={t("day.previous")}
          onClick={() => onChange(addDays(date, -1))}
        />
        <Button
          variant="ghost"
          size="sm"
          className="h-8 px-2.5 text-on-surface tabular"
          aria-label={`${label}. ${t("day.choose")}`}
          title={t("day.choose")}
          onClick={() => picker.current?.showPicker()}
        >
          {label}
        </Button>
        <IconButton
          icon="chevron_right"
          size="sm"
          label={t("day.next")}
          onClick={() => onChange(addDays(date, 1))}
        />
        {/* Only the browser's calendar: the button above opens it, and it opens below that. */}
        <input
          ref={picker}
          type="date"
          required
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 inset-y-0 opacity-0"
          value={date}
          onChange={(e) => pick(e.target.value)}
        />
      </div>
      {date === today ? null : (
        <Button variant="ghost" size="sm" onClick={() => onChange(today)}>
          {t("day.today")}
        </Button>
      )}
    </div>
  );
}
