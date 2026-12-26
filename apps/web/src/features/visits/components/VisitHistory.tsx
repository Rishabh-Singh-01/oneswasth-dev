import { formatVisitNumber, type PatientVisit } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { LoadMore } from "../../../components/LoadMore";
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
import { VisitStatusBadge } from "../../../components/VisitStatusBadge";
import { useClinicTime, useHasRole } from "../../auth";
import { useVisitHistory } from "../api";
import { useRecordsText } from "../use-records-text";
import { NoteSummary } from "./NoteSummary";

const NONE = "—";

function VisitRow({ visit, isDoctor }: { visit: PatientVisit; isDoctor: boolean }) {
  const { t } = useTranslation(["visits", "queue"]);
  const { date, time } = useClinicTime();
  const records = useRecordsText();
  const number = formatVisitNumber(visit.visitNumber);
  const hasNotes = visit.noteCount > 0 ? t("visits:history.hasNotes") : NONE;
  return (
    <TableRow>
      <TableCell className="whitespace-nowrap tabular">
        <p className="font-semibold">{number}</p>
        <p className="text-body-sm text-on-surface-variant">
          {`${date(visit.clinicDate)} · ${time(visit.registeredAt)}`}
        </p>
      </TableCell>
      <TableCell>
        <p className="font-medium">{visit.doctorName ?? NONE}</p>
        <p className="text-body-sm text-on-surface-variant">{visit.doctorSpecialization}</p>
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap gap-1.5">
          <Badge>{t(`queue:type.${visit.type}`)}</Badge>
          <VisitStatusBadge status={visit.status} />
        </div>
      </TableCell>
      <TableCell className="max-w-80">
        {isDoctor ? <NoteSummary visit={visit} /> : hasNotes}
      </TableCell>
      <TableCell className="text-body-sm">{records(visit) || NONE}</TableCell>
      <TableCell className="text-right">
        <Button asChild variant="ghost" size="xs">
          <Link to={`/visits/${visit.id}`} aria-label={t("visits:history.openFor", { number })}>
            {t("visits:history.open")}
          </Link>
        </Button>
      </TableCell>
    </TableRow>
  );
}

/** Every visit of a patient. What was written in them is shown to doctors only. */
export function VisitHistory({ patientId }: { patientId: string }) {
  const { t } = useTranslation(["visits", "patients"]);
  const history = useVisitHistory(patientId);
  const isDoctor = useHasRole("doctor");
  const visits = history.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("visits:history.title")}</CardTitle>
        <CardDescription>{t("visits:history.help")}</CardDescription>
      </CardHeader>
      <QueryState
        query={history}
        isEmpty={() => visits.length === 0}
        empty={{
          icon: "clinical_notes",
          title: t("visits:history.emptyTitle"),
          body: t("visits:history.emptyBody"),
        }}
      >
        {() => (
          <Table>
            <TableHeader>
              <tr>
                <TableHead>{t("visits:history.visit")}</TableHead>
                <TableHead>{t("visits:history.doctor")}</TableHead>
                <TableHead>{t("visits:history.status")}</TableHead>
                <TableHead>
                  {t(isDoctor ? "visits:history.summary" : "visits:history.notes")}
                </TableHead>
                <TableHead>{t("visits:history.records")}</TableHead>
                <TableHead className="text-right">{t("patients:columns.actions")}</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {visits.map((visit) => (
                <VisitRow key={visit.id} visit={visit} isDoctor={isDoctor} />
              ))}
            </TableBody>
          </Table>
        )}
      </QueryState>
      <LoadMore query={history} />
    </Card>
  );
}
