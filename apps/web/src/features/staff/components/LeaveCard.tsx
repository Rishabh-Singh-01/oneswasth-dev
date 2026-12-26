import type { DoctorDateException, DoctorDetail } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { SpecialDaysTable } from "../../../components/special-days/SpecialDaysTable";
import { Button } from "../../../components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { useLeave } from "../api";
import { useLeaveRows } from "../use-leave-rows";
import { AddLeaveDialog } from "./AddLeaveDialog";
import { CancelLeaveDialog } from "./CancelLeaveDialog";

/** The doctor's upcoming leave and special days, one day at a time, with add and cancel. */
export function LeaveCard({ doctor }: { doctor: DoctorDetail }) {
  const { t } = useTranslation("staff");
  const query = useLeave(doctor.id);
  const rowsOf = useLeaveRows(doctor.blocks);
  const [adding, setAdding] = useState(false);
  const [cancelling, setCancelling] = useState<DoctorDateException | null>(null);
  return (
    <Card>
      <CardHeader
        actions={
          <Button size="sm" variant="secondary" leadingIcon="add" onClick={() => setAdding(true)}>
            {t("leave.add")}
          </Button>
        }
      >
        <CardTitle>{t("leave.title")}</CardTitle>
        <CardDescription>{t("leave.help")}</CardDescription>
      </CardHeader>
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={{
          icon: "event_available",
          title: t("leave.emptyTitle"),
          body: t("leave.emptyBody"),
        }}
      >
        {({ items }) => (
          <SpecialDaysTable
            days={rowsOf(items)}
            heads={{
              date: t("leave.date"),
              kind: t("leave.typeAndHours"),
              note: t("leave.reason"),
              action: t("leave.action"),
            }}
            cancelLabel={t("leave.cancel")}
            cancelLabelFor={(date) => t("leave.cancelDay", { date })}
            onCancel={(id) => setCancelling(items.find((d) => d.id === id) ?? null)}
          />
        )}
      </QueryState>
      <AddLeaveDialog doctor={doctor} open={adding} onOpenChange={setAdding} />
      <CancelLeaveDialog
        doctorId={doctor.id}
        exception={cancelling}
        onClose={() => setCancelling(null)}
      />
    </Card>
  );
}
