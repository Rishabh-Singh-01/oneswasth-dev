import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { ScheduleTimeline } from "../../components/schedule/ScheduleTimeline";
import { Badge } from "../../components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Icon } from "../../components/ui/icon";
import { useHours } from "../../features/clinic";
import {
  AvailabilityBadge,
  AvailabilityPanel,
  StaleBanner,
  useMyQueue,
  useVisitText,
} from "../../features/queue";
import { LeaveView, useDoctor } from "../../features/staff";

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

/** Their own leave, once the doctor is loaded: the card above says so if that fails. */
function Leave({ doctorId }: { doctorId: string }) {
  const { data } = useDoctor(doctorId);
  return data ? <LeaveView doctor={data} /> : null;
}

/** The doctor's live availability, and the week and leave the owner has entered. */
export function MyAvailabilityPage() {
  const { t } = useTranslation("queue");
  const mine = useMyQueue();
  const { data } = mine;
  const text = useVisitText();
  const updatedAt = data?.queue.availability.updatedAt;
  return (
    <>
      <CommandBar
        title={t("myAvailability.title")}
        status={data ? <AvailabilityBadge status={data.queue.availability.status} /> : undefined}
        meta={data ? t("myAvailability.meta", { date: text.longDate(data.clinicDate) }) : undefined}
        actions={
          updatedAt ? (
            <span className="inline-flex items-center gap-1.5 text-body-sm text-on-surface-variant tabular">
              <Icon name="check_circle" size="sm" className="text-success" />
              {t("myAvailability.updated", { time: text.time(updatedAt) })}
            </span>
          ) : undefined
        }
      />
      <PageBody>
        <QueryState query={mine} keepData>
          {(data) => (
            <>
              <StaleBanner query={mine} />
              <AvailabilityPanel availability={data.queue.availability} />
              <WeeklySchedule doctorId={data.queue.doctorId} />
              <Leave doctorId={data.queue.doctorId} />
            </>
          )}
        </QueryState>
      </PageBody>
    </>
  );
}
