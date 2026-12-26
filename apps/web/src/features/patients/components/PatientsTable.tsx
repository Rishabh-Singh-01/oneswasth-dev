import type { PatientListItem, PatientSummary } from "@oneswasth/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { DueStateBadge } from "../../../components/DueStateBadge";
import { Avatar } from "../../../components/ui/avatar";
import { Button } from "../../../components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../components/ui/table";
import { usePatientText } from "../use-patient-text";

const NONE = "—";

export type PatientAction = (patient: PatientSummary) => ReactNode;

function PatientRow({
  patient,
  action,
  withFollowUp,
}: {
  withFollowUp: boolean;
  patient: PatientListItem;
  action?: PatientAction | undefined;
}) {
  const { t } = useTranslation("patients");
  const text = usePatientText();
  const to = `/patients/${patient.id}`;
  const { lastVisit, followUp } = patient;
  return (
    <TableRow>
      <TableCell>
        <div className="flex items-center gap-gutter-md">
          <Avatar name={patient.fullName} size="sm" tone="soft" />
          <div className="min-w-0">
            <Link to={to} className="font-semibold text-on-surface hover:text-primary">
              {patient.fullName}
            </Link>
            <p className="text-body-sm text-on-surface-variant tabular">{text.number(patient)}</p>
          </div>
        </div>
      </TableCell>
      <TableCell>{text.ageGender(patient) || NONE}</TableCell>
      <TableCell className="whitespace-nowrap tabular">{text.mobile(patient) ?? NONE}</TableCell>
      <TableCell>
        {lastVisit ? (
          <>
            <p className="whitespace-nowrap tabular">{text.date(lastVisit.clinicDate)}</p>
            <p className="text-body-sm text-on-surface-variant">{lastVisit.doctorName}</p>
          </>
        ) : (
          <span className="text-on-surface-variant">{t("list.notSeen")}</span>
        )}
      </TableCell>
      {withFollowUp ? (
        <TableCell>
          {followUp ? (
            <>
              <DueStateBadge state={followUp.dueState} />
              <p className="mt-gutter-xs whitespace-nowrap text-body-sm text-on-surface-variant tabular">
                {text.date(followUp.dueDate)}
              </p>
            </>
          ) : (
            NONE
          )}
        </TableCell>
      ) : null}
      <TableCell>
        <div className="flex items-center justify-end gap-gutter-xs">
          {action?.(patient)}
          <Button asChild variant="ghost" size="xs">
            <Link to={to} aria-label={`${t("list.open")}: ${patient.fullName}`}>
              {t("list.open")}
            </Link>
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

export function PatientsTable({
  patients,
  action,
  withFollowUp = false,
}: {
  patients: PatientListItem[];
  /** Adds the next follow-up of each. */
  withFollowUp?: boolean;
  /** An extra action before Open profile. */
  action?: PatientAction | undefined;
}) {
  const { t } = useTranslation("patients");
  return (
    <Table>
      <TableHeader>
        <tr>
          <TableHead>{t("columns.patient")}</TableHead>
          <TableHead>{t("columns.ageGender")}</TableHead>
          <TableHead>{t("columns.mobile")}</TableHead>
          <TableHead>{t("columns.lastVisit")}</TableHead>
          {withFollowUp ? <TableHead>{t("columns.followUp")}</TableHead> : null}
          <TableHead className="text-right">{t("columns.actions")}</TableHead>
        </tr>
      </TableHeader>
      <TableBody>
        {patients.map((p) => (
          <PatientRow key={p.id} patient={p} action={action} withFollowUp={withFollowUp} />
        ))}
      </TableBody>
    </Table>
  );
}
