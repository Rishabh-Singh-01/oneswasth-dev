import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { Badge } from "../../../components/ui/badge";
import { Card, CardHeader, CardRow, CardTitle } from "../../../components/ui/card";
import { formatClinicDateWithDay } from "../../../lib/format";
import { useDateExceptions } from "../api";

/** Upcoming holidays and special days, read-only. */
export function HolidaysView({ timezone }: { timezone: string }) {
  const { t } = useTranslation("clinic");
  const query = useDateExceptions();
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
        {(page) => (
          <ul>
            {page.items.map((d) => (
              <li key={d.id}>
                <CardRow>
                  <span className="text-mono-sm tabular">
                    {[formatClinicDateWithDay(d.date, timezone), d.note]
                      .filter(Boolean)
                      .join(" — ")}
                  </span>
                  <Badge variant={d.kind === "closed" ? "error" : "info"}>
                    {t(`dateExceptionKinds.${d.kind}`)}
                  </Badge>
                </CardRow>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
    </Card>
  );
}
