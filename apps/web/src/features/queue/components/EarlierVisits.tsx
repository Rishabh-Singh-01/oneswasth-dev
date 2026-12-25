import {
  canTransitionVisit,
  correctionsOf,
  type QueueBoard,
  type QueueVisit,
} from "@oneswasth/shared";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import type { QueueActions } from "../use-queue-actions";
import { useVisitText } from "../use-visit-text";
import { BoardNotice } from "./BoardNotice";
import { VisitsTable } from "./VisitsTable";

const ENDS = ["completed", "cancelled"] as const;
const canEnd = (visit: QueueVisit, to: (typeof ENDS)[number]) =>
  canTransitionVisit(visit.status, to) ||
  correctionsOf({ ...visit, isEarlierDay: true }).includes(to);

/** Visits nobody closed on an earlier day: one line, which opens to say how each ended. */
export function EarlierVisits({ board, actions }: { board: QueueBoard; actions: QueueActions }) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  const listId = useId();
  const [expanded, setExpanded] = useState(false);
  const { earlier } = board;
  const [first] = earlier;
  if (!first) {
    return null;
  }
  return (
    <Card>
      <BoardNotice
        className="rounded-none border-0"
        icon="history"
        title={t("earlier.notice", { count: earlier.length })}
        detail={
          earlier.length === 1
            ? [text.date(first.clinicDate), first.patient.fullName].join(" · ")
            : undefined
        }
        action={
          <Button
            variant="secondary"
            size="sm"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={() => setExpanded(!expanded)}
          >
            {t(expanded ? "hide" : "earlier.reconcile")}
          </Button>
        }
      />
      <div id={listId} hidden={!expanded}>
        <p className="border-t border-outline-variant px-gutter-xl py-gutter-md text-body-sm text-on-surface-variant">
          {t("earlier.help")}
        </p>
        <VisitsTable
          visits={earlier}
          heads={{
            status: t("columns.leftAs"),
            when: t("columns.date"),
            actions: t("columns.howEnded"),
          }}
          when={(v) => text.date(v.clinicDate)}
        >
          {(visit) =>
            ENDS.filter((to) => canEnd(visit, to)).map((to) => (
              <Button
                key={to}
                variant={to === "completed" ? "secondary" : "ghost"}
                size="xs"
                disabled={actions.offline || actions.busy}
                aria-label={`${t(`status.${to}`)}: ${visit.patient.fullName}`}
                onClick={() => actions.endEarlier(visit, to)}
              >
                {t(`status.${to}`)}
              </Button>
            ))
          }
        </VisitsTable>
      </div>
    </Card>
  );
}
