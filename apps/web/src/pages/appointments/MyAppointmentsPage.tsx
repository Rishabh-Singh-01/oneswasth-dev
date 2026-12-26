import { AppointmentPeriod } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { Badge } from "../../components/ui/badge";
import { TabItem, Tabs } from "../../components/ui/tabs";
import { MyAppointmentsList, useMyAppointments } from "../../features/appointments";
import { AvailabilityBadge, StaleBanner, useMyQueue } from "../../features/queue";

/** The doctor's own appointments, view only: reception books and confirms them. */
export function MyAppointmentsPage() {
  const { t } = useTranslation("appointments");
  const [params] = useSearchParams();
  const when = AppointmentPeriod.safeParse(params.get("when")).data ?? "today";
  const mine = useMyAppointments(when);
  const queue = useMyQueue().data?.queue;
  const [page] = mine.data?.pages ?? [];
  const count = { today: page?.todayCount, upcoming: page?.upcomingCount, past: undefined };
  return (
    <>
      <CommandBar
        title={t("mine.title")}
        status={queue ? <AvailabilityBadge status={queue.availability.status} /> : undefined}
        meta={t("mine.meta")}
        actions={
          <Badge variant="outline" icon="visibility">
            {t("mine.viewOnly")}
          </Badge>
        }
        tabs={
          <Tabs aria-label={t("mine.tabs.label")}>
            {AppointmentPeriod.options.map((period) => (
              <TabItem
                key={period}
                asChild
                active={period === when}
                {...(count[period] === undefined ? {} : { count: count[period] })}
              >
                <Link to={period === "today" ? "/my-appointments" : `?when=${period}`} replace>
                  {t(`mine.tabs.${period}`)}
                </Link>
              </TabItem>
            ))}
          </Tabs>
        }
      />
      <PageBody>
        {mine.data ? <StaleBanner query={mine} body={t("mine.stale")} /> : null}
        <MyAppointmentsList when={when} query={mine} />
      </PageBody>
    </>
  );
}
