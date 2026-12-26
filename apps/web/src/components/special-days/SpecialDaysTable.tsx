import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { dayLabel, hoursLabel, type SpecialDay } from "./special-day";

/** Special days for someone who manages them, each with a cancel button. */
export function SpecialDaysTable({
  days,
  heads,
  cancelLabel,
  cancelLabelFor,
  onCancel,
}: {
  days: readonly SpecialDay[];
  heads: { date: string; kind: string; note: string; action: string };
  cancelLabel: string;
  /** Names the day for a screen reader. */
  cancelLabelFor: (date: string) => string;
  onCancel: (id: string) => void;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{heads.date}</TableHead>
          <TableHead>{heads.kind}</TableHead>
          <TableHead>{heads.note}</TableHead>
          <TableHead className="text-right">{heads.action}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {days.map((day) => {
          const date = dayLabel(day.date);
          const hours = hoursLabel(day);
          return (
            <TableRow key={day.id}>
              <TableCell className="whitespace-nowrap tabular">{date}</TableCell>
              <TableCell>
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <Badge variant={day.tone}>{day.kindLabel}</Badge>
                  {hours ? <span className="text-mono-sm tabular">{hours}</span> : null}
                </div>
              </TableCell>
              <TableCell className="text-body-sm text-on-surface-variant">{day.note}</TableCell>
              <TableCell className="text-right">
                <Button
                  size="sm"
                  variant="danger-ghost"
                  aria-label={cancelLabelFor(date)}
                  onClick={() => onCancel(day.id)}
                >
                  {cancelLabel}
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
