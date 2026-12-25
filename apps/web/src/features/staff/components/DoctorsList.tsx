import type { DoctorSummary } from "@oneswasth/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Avatar } from "../../../components/ui/avatar";
import { Badge } from "../../../components/ui/badge";
import { Icon } from "../../../components/ui/icon";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../components/ui/table";
import { cn } from "../../../lib/utils";

/** `General Physician · Owner`: whatever of the two there is. */
function detailsOf(d: DoctorSummary, ownerChip: string): string {
  return [d.specialization, d.roles.includes("owner") ? ownerChip : undefined]
    .filter(Boolean)
    .join(" · ");
}

/** The list endpoint says only whether there is a schedule, not how many hours it has. */
function scheduleKey(d: DoctorSummary) {
  if (d.weeklyBlockCount === 0) {
    return "noSchedule";
  }
  return d.status === "active" ? "scheduleSet" : "scheduleKept";
}

type Availability = (doctorId: string) => ReactNode;

function DoctorRow({
  doctor,
  availability,
}: {
  doctor: DoctorSummary;
  availability: Availability;
}) {
  const { t } = useTranslation("staff");
  const active = doctor.status === "active";
  const to = `/setup/doctors/${doctor.id}`;
  const missing = active && doctor.weeklyBlockCount === 0;
  return (
    <TableRow>
      <TableCell>
        <div className="flex items-center gap-gutter-md">
          <Avatar tone={active ? "solid" : "soft"} name={doctor.fullName} />
          <div>
            <Link
              to={to}
              className={cn(
                "font-title text-title-sm hover:text-primary hover:underline",
                !active && "text-on-surface-variant",
              )}
            >
              {doctor.fullName}
            </Link>
            <p className="text-body-sm text-on-surface-variant">
              {detailsOf(doctor, t("doctors.ownerChip"))}
            </p>
          </div>
        </div>
      </TableCell>
      <TableCell className="whitespace-nowrap">{doctor.room}</TableCell>
      <TableCell className={cn(missing ? "text-on-warning-container" : "text-on-surface-variant")}>
        {t(`doctors.${scheduleKey(doctor)}`)}
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <Badge variant={active ? "success" : "neutral"} dot>
            {t(`status.${doctor.status}`)}
          </Badge>
          {active ? availability(doctor.id) : null}
        </div>
      </TableCell>
      <TableCell className="text-right">
        <Link to={to} tabIndex={-1} aria-hidden="true" className="text-on-surface-variant">
          <Icon name="chevron_right" />
        </Link>
      </TableCell>
    </TableRow>
  );
}

/** The clinic's doctors; a name opens that doctor's profile and weekly schedule. */
export function DoctorsList({
  doctors,
  availability,
}: {
  doctors: DoctorSummary[];
  /** Today's live availability of a doctor, next to their status. */
  availability: Availability;
}) {
  const { t } = useTranslation("staff");
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("doctors.columns.doctor")}</TableHead>
          <TableHead>{t("doctors.columns.room")}</TableHead>
          <TableHead>{t("doctors.columns.schedule")}</TableHead>
          <TableHead>{t("doctors.columns.status")}</TableHead>
          <TableHead>
            <span className="sr-only">{t("doctors.edit")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {doctors.map((d) => (
          <DoctorRow key={d.id} doctor={d} availability={availability} />
        ))}
      </TableBody>
    </Table>
  );
}
