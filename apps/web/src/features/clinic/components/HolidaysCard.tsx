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
import { formatClinicDateWithDay, formatTimeOfDay } from "../../../lib/format";
import { useDateExceptions } from "../api";
import { AddHolidayDialog } from "./AddHolidayDialog";
import { CancelHolidayDialog } from "./CancelHolidayDialog";

/** Upcoming holidays and special-hours days, with add and cancel. */
export function HolidaysCard({ timezone }: { timezone: string }) {
  const { t } = useTranslation("clinic");
  const query = useDateExceptions();
  const [adding, setAdding] = useState(false);
  const [cancelling, setCancelling] = useState<DateException | null>(null);
  return (
    <Card>
      <CardHeader
        actions={
          <Button leadingIcon="event_busy" onClick={() => setAdding(true)}>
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
        {(page) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("holidays.date")}</TableHead>
                <TableHead>{t("holidays.typeAndHours")}</TableHead>
                <TableHead>{t("holidays.reason")}</TableHead>
                <TableHead className="text-right">{t("holidays.action")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.items.map((d) => {
                const date = formatClinicDateWithDay(d.date, timezone);
                return (
                  <TableRow key={d.id}>
                    <TableCell className="font-mono text-mono-sm tabular whitespace-nowrap">
                      {date}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-gutter-sm">
                        <Badge variant={d.kind === "closed" ? "error" : "info"}>
                          {t(`dateExceptionKinds.${d.kind}`)}
                        </Badge>
                        {d.opensAt && d.closesAt ? (
                          <span className="font-mono text-mono-sm tabular">
                            {`${formatTimeOfDay(d.opensAt)} – ${formatTimeOfDay(d.closesAt)}`}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-body-sm text-on-surface-variant">{d.note}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="danger"
                        className="border-0 bg-transparent"
                        aria-label={t("holidays.cancelDay", { date })}
                        onClick={() => setCancelling(d)}
                      >
                        {t("holidays.cancel")}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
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
