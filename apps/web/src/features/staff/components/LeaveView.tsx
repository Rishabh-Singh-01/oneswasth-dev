import type { DoctorDetail } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { SpecialDaysList } from "../../../components/special-days/SpecialDaysList";
import { Badge } from "../../../components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { useLeave } from "../api";
import { useLeaveRows } from "../use-leave-rows";

/** The doctor's own upcoming leave, read-only: the owner enters it. */
export function LeaveView({ doctor }: { doctor: DoctorDetail }) {
  const { t } = useTranslation("staff");
  const query = useLeave(doctor.id);
  const rowsOf = useLeaveRows(doctor.blocks);
  return (
    <Card>
      <CardHeader
        actions={
          <Badge variant="outline" icon="visibility">
            {t("leave.viewOnly")}
          </Badge>
        }
      >
        <CardTitle>{t("leave.title")}</CardTitle>
        <CardDescription>{t("leave.viewHelp")}</CardDescription>
      </CardHeader>
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={{ icon: "event_available", title: t("leave.emptyTitle") }}
      >
        {({ items }) => <SpecialDaysList days={rowsOf(items)} />}
      </QueryState>
    </Card>
  );
}
