import { useTranslation } from "react-i18next";
import { LoadMore } from "../../../components/LoadMore";
import { QueryState } from "../../../components/QueryState";
import { Card, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { EmptyState } from "../../../components/ui/empty-state";
import { useServerNow } from "../../../lib/use-now";
import { useAttentionList } from "../api";
import { AppointmentsList, type ListContext } from "./AppointmentsList";

/**
 * Every appointment that needs a decision, on any day: a flagged one next week would otherwise be
 * seen only on that day.
 */
export function AttentionAppointments({
  serverTime,
  receivedAt,
  context,
}: {
  serverTime: string;
  receivedAt: number;
  context: ListContext;
}) {
  const { t } = useTranslation("appointments");
  const list = useAttentionList();
  const now = useServerNow(serverTime, receivedAt);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("tabs.attention")}</CardTitle>
        <CardDescription>{t("attention.help")}</CardDescription>
      </CardHeader>
      <QueryState query={list} keepData>
        {({ pages }) => (
          <AppointmentsList
            appointments={pages.flatMap((p) => p.items)}
            now={now}
            withDate
            empty={
              <EmptyState
                icon="event_available"
                title={t("empty.attentionTitle")}
                body={t("empty.attentionBody")}
              />
            }
            context={context}
          />
        )}
      </QueryState>
      <LoadMore query={list} />
    </Card>
  );
}
