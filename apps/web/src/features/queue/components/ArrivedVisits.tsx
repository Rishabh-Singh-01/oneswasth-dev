import type { QueueBoard } from "@oneswasth/shared";
import type { Ref } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import type { QueueActions } from "../use-queue-actions";
import { useVisitText } from "../use-visit-text";
import { AddToQueueButton } from "./AddToQueueButton";
import type { OpenVisitDialog } from "./VisitDialogs";
import { VisitsTable } from "./VisitsTable";

/** Arrived today, but not in a queue yet. */
export function ArrivedVisits({
  board,
  now,
  actions,
  open,
  headingRef,
}: {
  board: QueueBoard;
  now: number;
  actions: QueueActions;
  open: OpenVisitDialog;
  /** Where the notice at the top of the page leads. */
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  if (board.arrived.length === 0) {
    return null;
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle ref={headingRef} tabIndex={-1}>
          {t("arrived.title", { count: board.arrived.length })}
        </CardTitle>
        <CardDescription>{t("arrived.help")}</CardDescription>
      </CardHeader>
      <VisitsTable
        visits={board.arrived}
        heads={{ when: t("columns.arrived"), actions: t("columns.actions") }}
        when={(v) => (
          <>
            <p>{text.time(v.registeredAt)}</p>
            <p className="text-body-sm text-on-surface-variant">
              {t("arrived.ago", { time: text.minutes(v.registeredAt, now) })}
            </p>
          </>
        )}
      >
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
