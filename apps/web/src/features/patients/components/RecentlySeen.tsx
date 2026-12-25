import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { Card, CardHeader, CardTitle } from "../../../components/ui/card";
import { useRecentlySeen } from "../api";
import { PatientsTable } from "./PatientsTable";

/** Where a doctor's search starts: the patients they saw last. */
export function RecentlySeen() {
  const { t } = useTranslation("patients");
  const seen = useRecentlySeen();
  return (
    <Card>
      <CardHeader
        actions={
          seen.data?.items.length ? (
            <p className="text-body-sm text-on-surface-variant tabular">
              {t("list.showing", { count: seen.data.items.length })}
            </p>
          ) : undefined
        }
      >
        <CardTitle>{t("list.seen")}</CardTitle>
      </CardHeader>
      <QueryState
        query={seen}
        isEmpty={({ items }) => items.length === 0}
        empty={{
          icon: "person_search",
          title: t("list.seenEmptyTitle"),
          body: t("list.seenEmptyBody"),
        }}
      >
        {({ items }) => <PatientsTable patients={items} />}
      </QueryState>
    </Card>
  );
}
