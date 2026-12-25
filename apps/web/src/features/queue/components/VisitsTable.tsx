import type { QueueVisit } from "@oneswasth/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../components/ui/table";
import { VisitStatusBadge } from "../../../components/VisitStatusBadge";
import { VisitPatient } from "./VisitPatient";

type VisitsTableProps = {
  visits: readonly QueueVisit[];
  /** The headings that differ. Without `status` there is no status column. */
  heads: { status?: string; when: string; actions: string };
  when: (visit: QueueVisit) => ReactNode;
  /** The actions of a row. */
  children: (visit: QueueVisit) => ReactNode;
};

/** A table of visits outside the queues: patient, doctor, status, when, actions. */
export function VisitsTable({ visits, heads, when, children }: VisitsTableProps) {
  const { t } = useTranslation("queue");
  return (
    <Table>
      <TableHeader>
        <tr>
          <TableHead>{t("columns.patient")}</TableHead>
          <TableHead>{t("columns.doctor")}</TableHead>
          {heads.status ? <TableHead>{heads.status}</TableHead> : null}
          <TableHead>{heads.when}</TableHead>
          <TableHead className="text-right">{heads.actions}</TableHead>
        </tr>
      </TableHeader>
      <TableBody>
        {visits.map((visit) => (
          <TableRow key={visit.id}>
            <TableCell>
              <VisitPatient visit={visit} />
            </TableCell>
            <TableCell>
              {visit.doctorName ?? (
                <span className="text-on-surface-variant">{t("arrived.noDoctor")}</span>
              )}
            </TableCell>
            {heads.status ? (
              <TableCell>
                <VisitStatusBadge status={visit.status} />
              </TableCell>
            ) : null}
            <TableCell className="whitespace-nowrap tabular">{when(visit)}</TableCell>
            <TableCell>
              <div className="flex items-center justify-end gap-gutter-xs">{children(visit)}</div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
