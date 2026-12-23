import { formatTimeOfDay } from "../lib/format";
import { Select } from "./ui/select";

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
/** Every quarter hour of the day (a 5-minute step is allowed by the API but 288 options is unusable). */
const OPTIONS = Array.from({ length: 96 }, (_, i) => clock(i * 15));

/** A time of day (`"14:30"`) picked from a 12-hour list; a stored value off the grid stays selectable. */
export function TimeSelect({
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
      tabular
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-8.5 w-32 text-body-sm"
    >
      {options.map((o) => (
        <option key={o} value={o}>
          {formatTimeOfDay(o)}
        </option>
      ))}
    </Select>
  );
}
