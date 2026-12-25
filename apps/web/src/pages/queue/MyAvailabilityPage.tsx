import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { ScheduleTimeline } from "../../components/schedule/ScheduleTimeline";
import { Badge } from "../../components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { useHours } from "../../features/clinic";
import {
  AvailabilityBadge,
  AvailabilityPanel,
  LiveIndicator,
  StaleBanner,
  useMyQueue,
} from "../../features/queue";
import { useDoctor } from "../../features/staff";

function WeeklySchedule({ doctorId }: { doctorId: string }) {
  const { t } = useTranslation("queue");
  const doctor = useDoctor(doctorId);
  const hours = useHours();
  const [openDay, setOpenDay] = useState<number | null>(null);
  return (
    <Card>
      <CardHeader
        actions={
          <Badge variant="outline" icon="visibility">
            {t("myAvailability.viewOnly")}
          </Badge>
        }
      >
        <CardTitle>{t("myAvailability.schedule")}</CardTitle>
        <CardDescription>{t("myAvailability.scheduleHelp")}</CardDescription>
      </CardHeader>
      <QueryState query={doctor}>
        {(d) => (
          <QueryState query={hours}>
            {(h) => (
              <ScheduleTimeline
                rows={d.blocks.map(({ weekday, startsAt, endsAt }) => ({
                  weekday,
                  start: startsAt,
                  end: endsAt,
                }))}
                hours={h.weekly}
                openDay={openDay}
                onOpenDay={setOpenDay}
              />
            )}
          </QueryState>
        )}
      </QueryState>
    </Card>
  );
}

/** The doctor's live availability, and the week the owner has set. */
export function MyAvailabilityPage() {
  const { t } = useTranslation("queue");
  const mine = useMyQueue();
  const { data } = mine;
  return (
    <>
      <CommandBar
        title={t("myAvailability.title")}
        status={data ? <AvailabilityBadge status={data.queue.availability.status} /> : undefined}
        actions={<LiveIndicator updatedAt={mine.dataUpdatedAt} />}
      />
      <PageBody>
        {data ? (
          <>
            <StaleBanner query={mine} />
            <AvailabilityPanel availability={data.queue.availability} />
            <WeeklySchedule doctorId={data.queue.doctorId} />
          </>
        ) : (
          <QueryState query={mine}>{() => null}</QueryState>
        )}
      </PageBody>
    </>
  );
}
