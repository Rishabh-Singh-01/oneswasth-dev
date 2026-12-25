import type { QueueVisit } from "@oneswasth/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "../../../components/ui/badge";
import { EmptyState } from "../../../components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../components/ui/table";
import { minutesSince } from "../../../lib/format";
import { cn } from "../../../lib/utils";
import { useVisitText } from "../use-visit-text";
import { QueueRank } from "./QueueRank";
import { VisitPatient } from "./VisitPatient";

/** From here on a wait is marked, so nobody is forgotten. */
const LONG_WAIT_MIN = 30;

function Arrived({ since, now }: { since: string; now: number }) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  const long = minutesSince(since, now) >= LONG_WAIT_MIN;
  return (
    <>
      <p className="whitespace-nowrap tabular">{text.time(since)}</p>
      <p
        className={cn(
          "whitespace-nowrap text-body-sm tabular",
          long ? "font-semibold text-on-warning-container" : "text-on-surface-variant",
        )}
      >
        {t("waiting.wait", { time: text.minutes(since, now) })}
      </p>
    </>
  );
}

/** A doctor's waiting list, in order. The actions of a row come from the screen. */
export function WaitingTable({
  waiting,
  now,
  showReason = false,
  children,
}: {
  waiting: readonly QueueVisit[];
  now: number;
  showReason?: boolean;
  children: (visit: QueueVisit, index: number) => ReactNode;
}) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  if (waiting.length === 0) {
    return (
      <EmptyState icon="event_available" title={t("waiting.empty")} body={t("waiting.emptyBody")} />
    );
  }
  return (
    <Table>
      <TableHeader>
        <tr>
          <TableHead>{t("columns.rank")}</TableHead>
          <TableHead>{t("columns.patient")}</TableHead>
          <TableHead>{t("columns.type")}</TableHead>
          <TableHead>{t("columns.arrived")}</TableHead>
          <TableHead className="text-right">{t("columns.actions")}</TableHead>
        </tr>
      </TableHeader>
      <TableBody>
        {waiting.map((visit, index) => (
          <TableRow key={visit.id}>
            <TableCell>
              <QueueRank rank={index + 1} />
            </TableCell>
            <TableCell>
              <VisitPatient visit={visit} showReason={showReason} />
            </TableCell>
            <TableCell>
              <Badge
                variant={visit.type === "walk_in" ? "neutral" : "info"}
                icon={visit.type === "walk_in" ? "directions_walk" : "event"}
                className="tabular"
              >
                {text.type(visit)}
              </Badge>
            </TableCell>
            <TableCell>
              <Arrived since={visit.waitingAt ?? visit.registeredAt} now={now} />
            </TableCell>
            <TableCell>
              <div className="flex items-center justify-end gap-gutter-xs">
                {children(visit, index)}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
