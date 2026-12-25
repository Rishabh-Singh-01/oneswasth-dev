import type { MyQueueResponse, QueueVisit } from "@oneswasth/shared";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { SpotlightCard } from "../../../components/SpotlightCard";
import { StatStrip } from "../../../components/StatStrip";
import { Alert } from "../../../components/ui/alert";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardDescription, CardHeader } from "../../../components/ui/card";
import { EmptyState } from "../../../components/ui/empty-state";
import { Icon } from "../../../components/ui/icon";
import { IdChip } from "../../../components/ui/id-chip";
import { formatDuration } from "../../../lib/format";
import { useServerNow } from "../../../lib/use-now";
import { takesPatients } from "../board";
import { type QueueActions, useQueueActions } from "../use-queue-actions";
import { useVisitText } from "../use-visit-text";
import { ClosedDayAlert } from "./ClinicDay";
import { WaitingTable } from "./WaitingTable";

const NONE = "—";

function Current({
  visit,
  now,
  actions,
}: {
  visit: QueueVisit;
  now: number;
  actions: QueueActions;
}) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  const since = visit.consultingAt ?? visit.registeredAt;
  return (
    <SpotlightCard
      name={visit.patient.fullName}
      eyebrow={
        <>
          <Badge variant="info" dot>
            {t("consulting.now")}
          </Badge>
          <IdChip>{text.number(visit)}</IdChip>
          <span>
            {[
              t(`type.${visit.type}`),
              t("consulting.started", { time: text.time(since) }),
              text.minutes(since, now),
            ].join(" · ")}
          </span>
        </>
      }
      facts={text.patientFacts(visit)}
      actions={
        <>
          <Button
            leadingIcon="check_circle"
            disabled={actions.offline || actions.busy}
            onClick={() => actions.complete(visit)}
          >
            {t("actions.complete")}
          </Button>
          <Button asChild variant="secondary">
            <Link to={`/patients/${visit.patient.id}`}>
              <Icon name="folder_shared" size="md" />
              {t("actions.profile")}
            </Link>
          </Button>
        </>
      }
    >
      {visit.reason ? (
        <dl className="rounded-lg border border-outline-variant bg-surface-container-low px-gutter-lg py-gutter-md">
          <dt className="text-body-sm text-on-surface-variant">{t("add.reason")}</dt>
          <dd className="font-medium wrap-break-word">{visit.reason}</dd>
        </dl>
      ) : null}
    </SpotlightCard>
  );
}

/** The doctor's own queue: who is inside, and who is next. */
export function MyQueueView({ data, receivedAt }: { data: MyQueueResponse; receivedAt: number }) {
  const { t } = useTranslation("queue");
  const headingId = useId();
  const actions = useQueueActions();
  const now = useServerNow(data.serverTime, receivedAt);
  const { queue } = data;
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
        ]}
        progress={{
          label: t("stats.list"),
          done: completedCount,
          total: completedCount + waiting.length + (consulting ? 1 : 0),
        }}
      />
      {consulting ? (
        <Current visit={consulting} now={now} actions={actions} />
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
