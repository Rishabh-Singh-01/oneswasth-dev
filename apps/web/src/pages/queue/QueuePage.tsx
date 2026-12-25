import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { Button } from "../../components/ui/button";
import { Icon } from "../../components/ui/icon";
import {
  CloseDayButton,
  LiveIndicator,
  QueueBoardView,
  QueueTabs,
  RefreshButton,
  StaleBanner,
  useBoard,
  useVisitText,
} from "../../features/queue";

/** Reception's live queue of the whole clinic. */
export function QueuePage() {
  const { t } = useTranslation("queue");
  const [params] = useSearchParams();
  const board = useBoard();
  const text = useVisitText();
  const { data } = board;
  // A doctor who is no longer listed falls back to everyone.
  const doctorId = data?.doctors.find((d) => d.doctorId === params.get("doctor"))?.doctorId;
  return (
    <>
      <CommandBar
        title={t("title")}
        meta={data ? t("meta", { date: text.longDate(data.clinicDate) }) : undefined}
        actions={
          <>
            <LiveIndicator updatedAt={board.dataUpdatedAt} />
            <RefreshButton onRefresh={() => board.refetch()} />
            <span aria-hidden="true" className="h-5 w-px bg-outline-variant max-sm:hidden" />
            {data && !data.closure ? <CloseDayButton board={data} /> : null}
            <Button asChild size="sm">
              <Link to="/queue/add">
                <Icon name="person_add" size="md" />
                {t("add.walkIn")}
              </Link>
            </Button>
          </>
        }
        tabs={data ? <QueueTabs board={data} doctorId={doctorId} /> : undefined}
      />
      <PageBody>
        {/* Rendered from data alone: a failed refresh must not take the queue off the screen. */}
        <QueryState query={board} keepData>
          {(data) => (
            <>
              <StaleBanner query={board} />
              <QueueBoardView board={data} receivedAt={board.dataUpdatedAt} doctorId={doctorId} />
            </>
          )}
        </QueryState>
      </PageBody>
    </>
  );
}
