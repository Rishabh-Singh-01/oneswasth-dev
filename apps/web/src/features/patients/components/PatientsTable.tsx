import type { PatientSummary } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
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

function PatientRow({ patient }: { patient: PatientSummary }) {
  const { t } = useTranslation("patients");
  const text = usePatientText();
  const to = `/patients/${patient.id}`;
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
      <TableCell className="whitespace-nowrap tabular">{text.date(patient.registeredAt)}</TableCell>
      <TableCell className="text-right">
        <Button asChild variant="ghost" size="xs">
          <Link to={to} aria-label={`${t("list.open")}: ${patient.fullName}`}>
            {t("list.open")}
          </Link>
        </Button>
      </TableCell>
    </TableRow>
  );
}

export function PatientsTable({ patients }: { patients: PatientSummary[] }) {
  const { t } = useTranslation("patients");
  return (
    <Table>
      <TableHeader>
        <tr>
          <TableHead>{t("columns.patient")}</TableHead>
          <TableHead>{t("columns.ageGender")}</TableHead>
          <TableHead>{t("columns.mobile")}</TableHead>
          <TableHead>{t("columns.registered")}</TableHead>
          <TableHead className="text-right">{t("columns.actions")}</TableHead>
        </tr>
      </TableHeader>
      <TableBody>
        {patients.map((p) => (
          <PatientRow key={p.id} patient={p} />
        ))}
      </TableBody>
    </Table>
  );
}
