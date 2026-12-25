import type { AppointmentPeriod } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { LoadMore } from "../../../components/LoadMore";
import { QueryState } from "../../../components/QueryState";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import type { useMyAppointments } from "../api";
import { AppointmentsTable } from "./AppointmentsTable";

/** The doctor's own appointments of one period, view only. */
export function MyAppointmentsList({
  when,
  query,
}: {
  when: AppointmentPeriod;
  query: ReturnType<typeof useMyAppointments>;
}) {
  const { t } = useTranslation("appointments");
  const flagged = query.data?.pages[0]?.flaggedCount ?? 0;
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <>
      {flagged > 0 && when !== "past" ? (
        <Alert variant="warning" icon="flag" title={t("mine.flagged", { count: flagged })}>
          {t("mine.flaggedHelp")}
        </Alert>
      ) : null}
      <Card>
        <QueryState
          query={query}
          keepData
          isEmpty={() => items.length === 0}
          empty={{
            icon: "event_available",
            title: t(`mine.empty.${when}`),
            body: t("mine.emptyBody"),
          }}
        >
          {({ pages }) => (
            <AppointmentsTable
              appointments={items}
              today={pages[0]?.clinicDate ?? ""}
              withDate={when !== "today"}
              own
            >
              {({ patient }) => (
                <Button asChild variant="ghost" size="xs">
                  <Link
                    to={`/patients/${patient.id}`}
                    aria-label={t("actions.named", {
                      action: t("actions.openProfile"),
                      name: patient.fullName,
                    })}
                  >
                    {t("actions.openProfile")}
                  </Link>
                </Button>
              )}
            </AppointmentsTable>
          )}
        </QueryState>
        <LoadMore query={query} summary={t("mine.showing", { count: items.length })} />
      </Card>
    </>
  );
}
