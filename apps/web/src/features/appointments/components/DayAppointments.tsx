import type { AppointmentDayResponse } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { EmptyState } from "../../../components/ui/empty-state";
import { useServerNow } from "../../../lib/use-now";
import { type DayTab, inTab } from "../appointment-list";
import { AppointmentsList, type ListContext } from "./AppointmentsList";

/** One tab of one day, for every doctor or one. */
export function DayAppointments({
  data,
  receivedAt,
  tab,
  doctorId,
  attentionHref,
  context,
}: {
  data: AppointmentDayResponse;
  /** When the list arrived, on this device's clock. */
  receivedAt: number;
  tab: DayTab;
  /** Empty: every doctor. */
  doctorId: string;
  attentionHref: string;
  context: ListContext;
}) {
  const { t } = useTranslation("appointments");
  const now = useServerNow(data.serverTime, receivedAt);
  const ofDoctor = doctorId ? data.items.filter((a) => a.doctorId === doctorId) : data.items;
  return (
    <>
      {data.attentionCount > 0 ? (
        <Alert
          variant="warning"
          icon="flag"
          title={t("attention.notice", { count: data.attentionCount })}
          action={
            <Button asChild variant="secondary" size="sm">
              <Link to={attentionHref} replace>
                {t("attention.review")}
              </Link>
            </Button>
          }
        >
          {t("attention.noticeHelp")}
        </Alert>
      ) : null}
      <Card>
        <AppointmentsList
          appointments={inTab(ofDoctor, tab)}
          now={now}
          empty={
            <EmptyState icon="event_available" title={t("empty.title")} body={t("empty.body")} />
          }
          context={context}
        />
      </Card>
    </>
  );
}
