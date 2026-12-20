import type { DateException } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../components/ui/table";
import { formatClinicDate, formatTimeOfDay } from "../../../lib/format";
import { useDateExceptions } from "../api";
import { AddHolidayDialog } from "./AddHolidayDialog";
import { CancelHolidayDialog } from "./CancelHolidayDialog";

/** Upcoming holidays and special-hours days, with add and cancel. */
export function HolidaysCard({
  timezone,
  readOnly = false,
}: {
  timezone: string;
  readOnly?: boolean;
}) {
  const { t } = useTranslation("clinic");
  const query = useDateExceptions();
  const [adding, setAdding] = useState(false);
  const [cancelling, setCancelling] = useState<DateException | null>(null);
  return (
    <Card>
      <CardHeader
        actions={
          readOnly ? undefined : (
            <Button size="sm" leadingIcon="add" onClick={() => setAdding(true)}>
              {t("holidays.add")}
            </Button>
          )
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
        }}
      >
        {(page) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("holidays.date")}</TableHead>
                <TableHead>{t("holidays.kind")}</TableHead>
                <TableHead>{t("holidays.hours")}</TableHead>
                <TableHead>{t("holidays.note")}</TableHead>
                {readOnly ? null : (
                  <TableHead>
                    <span className="sr-only">{t("holidays.cancel")}</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.items.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="tabular">{formatClinicDate(d.date, timezone)}</TableCell>
                  <TableCell>
                    <Badge variant={d.kind === "closed" ? "neutral" : "info"}>
                      {t(`dateExceptionKinds.${d.kind}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="tabular">
                    {d.opensAt && d.closesAt
                      ? `${formatTimeOfDay(d.opensAt)} – ${formatTimeOfDay(d.closesAt)}`
                      : t("holidays.closedAllDay")}
                  </TableCell>
                  <TableCell>{d.note}</TableCell>
                  {readOnly ? null : (
                    <TableCell className="text-right">
                      <Button size="sm" variant="danger" onClick={() => setCancelling(d)}>
                        {t("holidays.cancel")}
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </QueryState>
      <AddHolidayDialog open={adding} onOpenChange={setAdding} />
      <CancelHolidayDialog
        exception={cancelling}
        timezone={timezone}
        onClose={() => setCancelling(null)}
      />
    </Card>
  );
}
