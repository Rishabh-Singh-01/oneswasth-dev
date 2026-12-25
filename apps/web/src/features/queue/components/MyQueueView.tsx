import type { MyQueueResponse, QueueVisit } from "@oneswasth/shared";
import { type ReactNode, useId } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { StatStrip } from "../../../components/StatStrip";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { Card, CardDescription, CardHeader } from "../../../components/ui/card";
import { EmptyState } from "../../../components/ui/empty-state";
import { formatDuration } from "../../../lib/format";
import { useServerNow } from "../../../lib/use-now";
import { takesPatients } from "../board";
import { useQueueActions } from "../use-queue-actions";
import { useVisitText } from "../use-visit-text";
import { ClosedDayAlert } from "./ClosedDayAlert";
import { CurrentPatient } from "./CurrentPatient";
import { WaitingTable } from "./WaitingTable";

const NONE = "—";

/** The doctor's own queue: who is inside, and who is next. */
export function MyQueueView({
  data,
  receivedAt,
  aside,
}: {
  data: MyQueueResponse;
  receivedAt: number;
  /** What to show beside the patient in consultation. */
  aside?: (visit: QueueVisit) => ReactNode;
}) {
  const { t } = useTranslation("queue");
  const headingId = useId();
  const actions = useQueueActions();
  const now = useServerNow(data.serverTime, receivedAt);
  const text = useVisitText();
  const { queue, nextAppointment: next } = data;
  const { waiting, consulting, completedCount } = queue;
  const average = data.averageConsultMin;
  return (
    <>
      {data.closure ? <ClosedDayAlert closure={data.closure} canReopen={false} /> : null}
      {takesPatients(queue) ? null : (
        <Alert variant="warning" icon="block" title={t("mine.blockedTitle")}>
          {t("mine.blockedBody")}
        </Alert>
      )}
      <StatStrip
        label={t("stats.label")}
        stats={[
          { label: t("stats.waiting"), value: waiting.length },
          { label: t("stats.seen"), value: completedCount },
          {
            label: t("stats.average"),
            value: average === undefined ? NONE : formatDuration(average),
          },
          {
            label: t("stats.next"),
            value: next ? text.time(next.startsAt) : NONE,
            sub: next?.patientName,
          },
        ]}
        progress={{
          label: t("stats.list"),
          done: completedCount,
          total: completedCount + waiting.length + (consulting ? 1 : 0),
        }}
      />
      {consulting ? (
        <CurrentPatient
          visit={consulting}
          now={now}
          actions={actions}
          aside={aside?.(consulting)}
        />
      ) : (
        <Card>
          <EmptyState
            icon="meeting_room"
            title={t("consulting.none")}
            body={t(waiting.length > 0 ? "mine.callNext" : "mine.nobody")}
          />
        </Card>
      )}
      <Card>
        <section aria-labelledby={headingId}>
          <CardHeader>
            <h2 id={headingId} className="font-headline text-headline-md">
              {t("waiting.title", { count: waiting.length })}
            </h2>
            <CardDescription>{t(consulting ? "mine.startHelp" : "mine.orderHelp")}</CardDescription>
          </CardHeader>
          <WaitingTable waiting={waiting} now={now} showReason>
            {(visit) => (
              <>
                <Button
                  variant="tonal"
                  size="xs"
                  disabled={actions.offline || actions.busy}
                  aria-label={t("actions.startFor", { name: visit.patient.fullName })}
                  onClick={() => actions.start(visit, queue)}
                >
                  {t("actions.start")}
                </Button>
                <Button asChild variant="ghost" size="xs">
                  <Link
                    to={`/patients/${visit.patient.id}`}
                    aria-label={t("actions.viewProfileFor", { name: visit.patient.fullName })}
                  >
                    {t("actions.viewProfile")}
                  </Link>
                </Button>
              </>
            )}
          </WaitingTable>
        </section>
      </Card>
    </>
  );
}
