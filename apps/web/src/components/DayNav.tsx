import { addDays, ClinicDate } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "./ui/button";
import { IconButton } from "./ui/icon-button";
import { Input } from "./ui/input";

/** Goes through the days one by one, or jumps to one. */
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
  // A half-typed date is not a day yet: the field keeps it, until the day on screen changes.
  const [typed, setTyped] = useState({ on: date, text: date });
  const type = (text: string) => {
    const next = ClinicDate.safeParse(text);
    // While a year is typed it reads 0002, 0020, 0202: wait for the whole of it.
    if (next.success && next.data >= "2000") {
      setTyped({ on: next.data, text });
      onChange(next.data);
    } else {
      setTyped({ on: date, text });
    }
  };
  return (
    <div className="flex items-center gap-gutter-xs">
      <IconButton
        icon="arrow_back"
        size="sm"
        label={t("day.previous")}
        onClick={() => onChange(addDays(date, -1))}
      />
      <Input
        type="date"
        tabular
        required
        aria-label={t("day.label")}
        className="h-8.5 w-38"
        value={typed.on === date ? typed.text : date}
        onChange={(e) => type(e.target.value)}
      />
      <IconButton
        icon="arrow_forward"
        size="sm"
        label={t("day.next")}
        onClick={() => onChange(addDays(date, 1))}
      />
      {date === today ? null : (
        <Button variant="secondary" size="sm" onClick={() => onChange(today)}>
          {t("day.today")}
        </Button>
      )}
    </div>
  );
}
