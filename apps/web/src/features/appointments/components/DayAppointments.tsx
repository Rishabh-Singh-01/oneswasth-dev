import type { AppointmentDayResponse } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Card } from "../../../components/ui/card";
import { EmptyState } from "../../../components/ui/empty-state";
import { useServerNow } from "../../../lib/use-now";
import { type DayTab, inTab } from "../appointment-list";
import { AppointmentsList, type ListContext } from "./AppointmentsList";
import { AttentionNotice } from "./AttentionNotice";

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
      <AttentionNotice count={data.attentionCount} today={data.clinicDate} href={attentionHref} />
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
