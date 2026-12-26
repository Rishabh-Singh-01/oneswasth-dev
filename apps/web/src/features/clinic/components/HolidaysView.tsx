import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { SpecialDaysList } from "../../../components/special-days/SpecialDaysList";
import { Card, CardHeader, CardTitle } from "../../../components/ui/card";
import { useDateExceptions } from "../api";
import { useHolidayRows } from "../use-holidays";

/** Upcoming holidays and special days, read-only. */
export function HolidaysView() {
  const { t } = useTranslation("clinic");
  const query = useDateExceptions();
  const rowsOf = useHolidayRows();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("holidays.upcomingTitle")}</CardTitle>
      </CardHeader>
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={{ icon: "event_available", title: t("holidays.emptyTitle") }}
      >
        {({ items }) => <SpecialDaysList days={rowsOf(items)} />}
      </QueryState>
    </Card>
  );
}
