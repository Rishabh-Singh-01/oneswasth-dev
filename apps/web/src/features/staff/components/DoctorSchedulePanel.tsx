import type { ClinicHoursBlock } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ScheduleTimeline } from "../../../components/schedule/ScheduleTimeline";
import { Card, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { Icon } from "../../../components/ui/icon";
import type { DoctorDraft } from "../use-doctor-draft";

/**
 * The week as a timeline. Blocks outside the clinic's hours get a warning, not an error (the owner
 * may mean it).
 */
export function DoctorSchedulePanel({
  schedule,
  hours,
}: {
  schedule: DoctorDraft["schedule"];
  hours: readonly ClinicHoursBlock[];
}) {
  const { t } = useTranslation("staff");
  const [openDay, setOpenDay] = useState<number | null>(null);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("doctor.scheduleTitle")}</CardTitle>
        <CardDescription>{t("doctor.scheduleHelp")}</CardDescription>
      </CardHeader>
      {schedule.outside ? (
        <p
          role="status"
          className="flex items-center gap-gutter-md border-b border-outline-variant bg-warning-container px-gutter-xl py-gutter-md text-body-sm text-on-warning-container"
        >
          <Icon name="schedule" size="md" />
          {t("doctor.outside", { count: schedule.outside })}
        </p>
      ) : null}
      <ScheduleTimeline
        rows={schedule.rows}
        hours={hours}
        onChange={schedule.change}
        problem={schedule.problem}
        openDay={openDay}
        onOpenDay={setOpenDay}
      />
    </Card>
  );
}
