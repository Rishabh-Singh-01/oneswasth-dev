import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { Card, CardHeader, CardTitle } from "../../../components/ui/card";
import { useRecentlySeen } from "../api";
import { PatientsTable } from "./PatientsTable";

/** Where a doctor's search starts: the patients they saw last. */
export function RecentlySeen() {
  const { t } = useTranslation("patients");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("list.seen")}</CardTitle>
      </CardHeader>
      <QueryState
        query={useRecentlySeen()}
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
