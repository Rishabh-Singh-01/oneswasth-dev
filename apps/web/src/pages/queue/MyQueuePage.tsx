import { useTranslation } from "react-i18next";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { DocumentsGlance } from "../../features/documents";
import { DueFollowUpGlance } from "../../features/follow-ups";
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
                  <div className="flex flex-col gap-gutter-lg">
                    <div>
                      <PreviousVisit patientId={visit.patient.id} doctorId={visit.doctorId} />
                    </div>
                    <DueFollowUpGlance patientId={visit.patient.id} />
                    <DocumentsGlance patientId={visit.patient.id} />
                  </div>
                )}
              />
            </>
          )}
        </QueryState>
      </PageBody>
    </>
  );
}
