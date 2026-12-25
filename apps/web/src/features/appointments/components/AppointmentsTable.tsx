import type { Appointment } from "@oneswasth/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Avatar } from "../../../components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../components/ui/table";
import { useAppointmentText } from "../use-appointment-text";
import { AppointmentStatusBadge } from "./AppointmentStatusBadge";

type AppointmentsTableProps = {
  appointments: readonly Appointment[];
  /** Today at the clinic. */
  today: string;
  /** The list goes over several days. */
  withDate?: boolean;
  /** The doctor's own list: no doctor column, and the patient's facts instead of their mobile. */
  own?: boolean;
  /** The actions of a row. */
  children: (appointment: Appointment) => ReactNode;
};

/** Appointments in the order given: time, patient, doctor, reason, status, actions. */
export function AppointmentsTable({
  appointments,
  today,
  withDate = false,
  own = false,
  children,
}: AppointmentsTableProps) {
  const { t } = useTranslation("appointments");
  const text = useAppointmentText();
  return (
    <Table>
      <TableHeader>
        <tr>
          <TableHead>{t(withDate ? "columns.date" : "columns.time")}</TableHead>
          <TableHead>{t("columns.patient")}</TableHead>
          {own ? null : <TableHead>{t("columns.doctor")}</TableHead>}
          <TableHead>{t("columns.reason")}</TableHead>
          <TableHead>{t("columns.status")}</TableHead>
          <TableHead className="text-right">{t("columns.actions")}</TableHead>
        </tr>
      </TableHeader>
      <TableBody>
        {appointments.map((a) => (
          <TableRow key={a.id}>
            <TableCell className="whitespace-nowrap font-label text-label-lg tabular">
              {withDate ? text.dayAndTime(a, today) : text.time(a.startsAt)}
            </TableCell>
            <TableCell>
              <div className="flex items-center gap-gutter-md">
                <Avatar name={a.patient.fullName} size="sm" tone="soft" />
                <div className="min-w-0">
                  <Link
                    to={`/patients/${a.patient.id}`}
                    className="font-semibold text-on-surface hover:text-primary"
                  >
                    {a.patient.fullName}
                  </Link>
                  <p className="text-body-sm text-on-surface-variant tabular">
                    {own ? text.facts(a) : text.contact(a)}
                  </p>
                </div>
              </div>
            </TableCell>
            {own ? null : <TableCell>{a.doctorName}</TableCell>}
            <TableCell className="max-w-64 text-body-sm wrap-break-word">{a.reason}</TableCell>
            <TableCell>
              <AppointmentStatusBadge appointment={a} today={today} />
            </TableCell>
            <TableCell>
              <div className="flex items-center justify-end gap-gutter-xs">{children(a)}</div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
