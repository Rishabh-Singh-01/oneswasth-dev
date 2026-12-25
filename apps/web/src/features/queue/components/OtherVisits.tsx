import {
  canTransitionVisit,
  correctionsOf,
  type QueueBoard,
  type QueueVisit,
} from "@oneswasth/shared";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../../../components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../components/ui/table";
import type { QueueActions } from "../use-queue-actions";
import { useVisitText } from "../use-visit-text";
import { AddToQueueButton } from "./AddToQueueButton";
import type { OpenVisitDialog } from "./VisitDialogs";
import { VisitPatient } from "./VisitPatient";
import { VisitStatusBadge } from "./VisitStatusBadge";

const NONE = "—";
const FIRST = 10;

/** A table of visits outside the queues: patient, doctor, status, when, actions. */
function VisitsTable({
  visits,
  when,
  children,
}: {
  visits: readonly QueueVisit[];
  when: (visit: QueueVisit) => string;
  children: (visit: QueueVisit) => ReactNode;
}) {
  const { t } = useTranslation("queue");
  return (
    <Table>
      <TableHeader>
        <tr>
          <TableHead>{t("columns.patient")}</TableHead>
          <TableHead>{t("columns.doctor")}</TableHead>
          <TableHead>{t("columns.status")}</TableHead>
          <TableHead>{t("columns.when")}</TableHead>
          <TableHead className="text-right">{t("columns.actions")}</TableHead>
        </tr>
      </TableHeader>
      <TableBody>
        {visits.map((visit) => (
          <TableRow key={visit.id}>
            <TableCell>
              <VisitPatient visit={visit} />
            </TableCell>
            <TableCell>{visit.doctorName ?? NONE}</TableCell>
            <TableCell>
              <VisitStatusBadge status={visit.status} />
            </TableCell>
            <TableCell className="whitespace-nowrap tabular">{when(visit)}</TableCell>
            <TableCell>
              <div className="flex items-center justify-end gap-gutter-xs">{children(visit)}</div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** Arrived today, but not in a queue yet. */
export function ArrivedVisits({
  board,
  actions,
  open,
}: {
  board: QueueBoard;
  actions: QueueActions;
  open: OpenVisitDialog;
}) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  if (board.arrived.length === 0) {
    return null;
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("arrived.title", { count: board.arrived.length })}</CardTitle>
        <CardDescription>{t("arrived.help")}</CardDescription>
      </CardHeader>
      <VisitsTable visits={board.arrived} when={(v) => text.time(v.registeredAt)}>
        {(visit) => (
          <>
            <AddToQueueButton patient={visit.patient} size="xs" />
            <Button
              variant="ghost"
              size="xs"
              disabled={actions.offline}
              aria-label={t("actions.cancelFor", { name: visit.patient.fullName })}
              onClick={() => open("cancel", visit)}
            >
              {t("cancel.confirm")}
            </Button>
          </>
        )}
      </VisitsTable>
    </Card>
  );
}

const ENDS = ["completed", "cancelled"] as const;
const canEnd = (visit: QueueVisit, to: (typeof ENDS)[number]) =>
  canTransitionVisit(visit.status, to) ||
  correctionsOf({ ...visit, isEarlierDay: true }).includes(to);

/** Visits nobody closed on an earlier day. They can only end. */
export function EarlierVisits({ board, actions }: { board: QueueBoard; actions: QueueActions }) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  if (board.earlier.length === 0) {
    return null;
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("earlier.title", { count: board.earlier.length })}</CardTitle>
        <CardDescription>{t("earlier.help")}</CardDescription>
      </CardHeader>
      <VisitsTable visits={board.earlier} when={(v) => text.date(v.clinicDate)}>
        {(visit) =>
          ENDS.filter((to) => canEnd(visit, to)).map((to) => (
            <Button
              key={to}
              variant={to === "completed" ? "secondary" : "ghost"}
              size="xs"
              disabled={actions.offline || actions.busy}
              aria-label={`${t(`status.${to}`)}: ${visit.patient.fullName}`}
              onClick={() => actions.end(visit, to)}
            >
              {t(`status.${to}`)}
            </Button>
          ))
        }
      </VisitsTable>
    </Card>
  );
}

/** Completed and cancelled today, latest first; the place to fix a wrong status. */
export function FinishedVisits({
  board,
  visits,
  actions,
  open,
}: {
  board: QueueBoard;
  visits: readonly QueueVisit[];
  actions: QueueActions;
  open: OpenVisitDialog;
}) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  const [all, setAll] = useState(false);
  if (visits.length === 0) {
    return null;
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("finished.title", { count: visits.length })}</CardTitle>
        <CardDescription>{t("finished.help")}</CardDescription>
      </CardHeader>
      <VisitsTable
        visits={all ? visits : visits.slice(0, FIRST)}
        when={(v) => text.time(v.completedAt ?? v.cancelledAt ?? board.serverTime)}
      >
        {(visit) =>
          correctionsOf({ ...visit, isEarlierDay: false }).length > 0 ? (
            <Button
              variant="ghost"
              size="xs"
              disabled={actions.offline}
              aria-label={t("actions.correctFor", { name: visit.patient.fullName })}
              onClick={() => open("correct", visit)}
            >
              {t("actions.correct")}
            </Button>
          ) : null
        }
      </VisitsTable>
      {visits.length > FIRST ? (
        <CardFooter>
          <Button variant="secondary" size="sm" onClick={() => setAll(!all)}>
            {t(all ? "finished.less" : "finished.all", { count: visits.length })}
          </Button>
        </CardFooter>
      ) : null}
    </Card>
  );
}
