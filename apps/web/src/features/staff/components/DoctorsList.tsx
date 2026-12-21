import type { DoctorSummary } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Avatar } from "../../../components/ui/avatar";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { CardDescription, CardHeader, CardRow, CardTitle } from "../../../components/ui/card";
import { cn } from "../../../lib/utils";

/** `General Physician · Room 1 · Owner`: whatever of the three there is. */
function detailsOf(d: DoctorSummary, ownerChip: string): string {
  return [d.specialization, d.room, d.roles.includes("owner") ? ownerChip : undefined]
    .filter(Boolean)
    .join(" · ");
}

function DoctorRow({ doctor }: { doctor: DoctorSummary }) {
  const { t } = useTranslation("staff");
  const active = doctor.status === "active";
  const hasSchedule = doctor.weeklyBlockCount > 0;
  return (
    <CardRow className={cn(!active && "bg-surface-container-low/30")}>
      <div className="flex items-start gap-gutter-md">
        <Avatar size="lg" tone={active ? "info" : "neutral"} name={doctor.fullName} />
        <div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <p
              className={cn(
                "font-title text-title-md",
                active ? "text-on-surface" : "text-on-surface-variant",
              )}
            >
              {doctor.fullName}
            </p>
            <Badge variant={active ? "success" : "neutral"}>{t(`status.${doctor.status}`)}</Badge>
            {active ? (
              <Badge
                variant={hasSchedule ? "info" : "warning"}
                icon={hasSchedule ? "event_available" : "schedule"}
              >
                {t(hasSchedule ? "doctors.scheduleSet" : "doctors.noSchedule")}
              </Badge>
            ) : null}
          </div>
          <p className="mt-gutter-xs text-body-sm text-on-surface-variant">
            {active
              ? detailsOf(doctor, t("doctors.ownerChip"))
              : t("doctors.removedNote", {
                  details: detailsOf(doctor, t("doctors.ownerChip")),
                })}
          </p>
        </div>
      </div>
      <Button asChild variant="secondary" trailingIcon="chevron_right">
        <Link
          to={`/setup/doctors/${doctor.id}`}
          aria-label={`${t("doctors.edit")}: ${doctor.fullName}`}
        >
          {t("doctors.edit")}
        </Link>
      </Button>
    </CardRow>
  );
}

/** The clinic's doctors, one row each; a row opens the doctor's profile and weekly schedule. */
export function DoctorsList({ doctors }: { doctors: DoctorSummary[] }) {
  const { t } = useTranslation("staff");
  return (
    <>
      <CardHeader>
        <CardTitle>{t("doctors.listTitle", { count: doctors.length })}</CardTitle>
        <CardDescription>{t("doctors.listHelp")}</CardDescription>
      </CardHeader>
      {doctors.map((d) => (
        <DoctorRow key={d.id} doctor={d} />
      ))}
    </>
  );
}
