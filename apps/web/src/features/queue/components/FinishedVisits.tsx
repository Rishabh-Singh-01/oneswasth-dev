import { correctionsOf, type QueueBoard, type QueueVisit } from "@oneswasth/shared";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../../../components/ui/card";
import type { QueueActions } from "../use-queue-actions";
import { useVisitText } from "../use-visit-text";
import type { OpenVisitDialog } from "./VisitDialogs";
import { VisitsTable } from "./VisitsTable";

const FIRST = 10;

/** Completed and cancelled today, latest first. Closed at first: it is there to fix a mistake. */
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
  const listId = useId();
  const [expanded, setExpanded] = useState(false);
  const [all, setAll] = useState(false);
  if (visits.length === 0) {
    return null;
  }
  const completed = visits.filter((v) => v.status === "completed").length;
  const shown = all ? visits : visits.slice(0, FIRST);
  const title = t("finished.title", { count: visits.length });
  const toggle = t(expanded ? "hide" : "show");
  return (
    <Card>
      <CardHeader
        className={expanded ? undefined : "border-b-0"}
        actions={
          <Button
            variant="secondary"
            size="sm"
            aria-expanded={expanded}
            aria-controls={listId}
            aria-label={`${toggle}: ${title}`}
            onClick={() => setExpanded(!expanded)}
          >
            {toggle}
          </Button>
        }
      >
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          {t("finished.summary", { completed, cancelled: visits.length - completed })}
        </CardDescription>
      </CardHeader>
      <div id={listId} hidden={!expanded}>
        <VisitsTable
          visits={shown}
          heads={{
            status: t("columns.status"),
            when: t("columns.finished"),
            actions: t("columns.actions"),
          }}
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
          <CardFooter className="justify-between">
            <p className="text-body-sm text-on-surface-variant">
              {t("finished.shown", { shown: shown.length, total: visits.length })}
            </p>
            <Button variant="secondary" size="sm" onClick={() => setAll(!all)}>
              {t(all ? "finished.less" : "finished.all", { count: visits.length })}
            </Button>
          </CardFooter>
        ) : null}
      </div>
    </Card>
  );
}
