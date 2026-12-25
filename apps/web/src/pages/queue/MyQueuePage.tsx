import { useTranslation } from "react-i18next";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import {
  AvailabilityBadge,
  AvailabilitySelect,
  LiveIndicator,
  MyQueueView,
  StaleBanner,
  useMyQueue,
  useVisitText,
} from "../../features/queue";
import { PreviousVisit } from "../../features/visits";

/** The doctor's own queue today. */
export function MyQueuePage() {
  const { t } = useTranslation("queue");
  const mine = useMyQueue();
  const text = useVisitText();
  const { data } = mine;
  return (
    <>
      <CommandBar
        title={t("mine.title")}
        status={data ? <AvailabilityBadge status={data.queue.availability.status} /> : undefined}
        meta={data ? t("mine.meta", { date: text.longDate(data.clinicDate) }) : undefined}
        actions={
          <>
            <LiveIndicator updatedAt={mine.dataUpdatedAt} />
            {data ? (
              <AvailabilitySelect
                availability={data.queue.availability}
                label={t("myAvailability.title")}
              />
            ) : null}
          </>
        }
      />
      <PageBody>
        <QueryState query={mine} keepData>
          {(data) => (
            <>
              <StaleBanner query={mine} />
              <MyQueueView
                data={data}
                receivedAt={mine.dataUpdatedAt}
                aside={(visit) => (
                  <PreviousVisit patientId={visit.patient.id} doctorId={visit.doctorId} />
                )}
              />
            </>
          )}
        </QueryState>
      </PageBody>
    </>
  );
}
