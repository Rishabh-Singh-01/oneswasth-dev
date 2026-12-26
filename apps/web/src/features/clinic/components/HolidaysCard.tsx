import type { DateException } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { SpecialDaysTable } from "../../../components/special-days/SpecialDaysTable";
import { Button } from "../../../components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { useDateExceptions } from "../api";
import { useHolidayRows } from "../use-holidays";
import { AddHolidayDialog } from "./AddHolidayDialog";
import { CancelHolidayDialog } from "./CancelHolidayDialog";

/** Upcoming holidays and special-hours days, with add and cancel. */
export function HolidaysCard() {
  const { t } = useTranslation("clinic");
  const query = useDateExceptions();
  const rowsOf = useHolidayRows();
  const [adding, setAdding] = useState(false);
  const [cancelling, setCancelling] = useState<DateException | null>(null);
  return (
    <Card>
      <CardHeader
        actions={
          <Button size="sm" variant="secondary" leadingIcon="add" onClick={() => setAdding(true)}>
            {t("holidays.add")}
          </Button>
        }
      >
        <CardTitle>{t("holidays.title")}</CardTitle>
        <CardDescription>{t("holidays.help")}</CardDescription>
      </CardHeader>
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={{
          icon: "event_available",
          title: t("holidays.emptyTitle"),
          body: t("holidays.emptyBody"),
          action: (
            <Button variant="secondary" onClick={() => setAdding(true)}>
              {t("holidays.add")}
            </Button>
          ),
        }}
      >
        {({ items }) => (
          <SpecialDaysTable
            days={rowsOf(items)}
            heads={{
              date: t("holidays.date"),
              kind: t("holidays.typeAndHours"),
              note: t("holidays.reason"),
              action: t("holidays.action"),
            }}
            cancelLabel={t("holidays.cancel")}
            cancelLabelFor={(date) => t("holidays.cancelDay", { date })}
            onCancel={(id) => setCancelling(items.find((d) => d.id === id) ?? null)}
          />
        )}
      </QueryState>
      <AddHolidayDialog open={adding} onOpenChange={setAdding} />
      <CancelHolidayDialog exception={cancelling} onClose={() => setCancelling(null)} />
    </Card>
  );
}
