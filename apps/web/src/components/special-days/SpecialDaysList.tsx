import { Badge } from "../ui/badge";
import { CardRow } from "../ui/card";
import { dayLabel, hoursLabel, type SpecialDay } from "./special-day";

/** Special days, view only. */
export function SpecialDaysList({ days }: { days: readonly SpecialDay[] }) {
  return (
    <ul>
      {days.map((day) => (
        <li key={day.id}>
          <CardRow>
            <span className="text-mono-sm tabular">
              {[dayLabel(day.date), hoursLabel(day), day.note].filter(Boolean).join(" — ")}
            </span>
            <Badge variant={day.tone}>{day.kindLabel}</Badge>
          </CardRow>
        </li>
      ))}
    </ul>
  );
}
