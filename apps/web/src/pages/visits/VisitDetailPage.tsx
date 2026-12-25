import { formatVisitNumber, type VisitDetail } from "@oneswasth/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { BackLink } from "../../components/BackLink";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { Button } from "../../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../../components/ui/card";
import { VisitStatusBadge } from "../../components/VisitStatusBadge";
import { useMe } from "../../features/auth";
import { CompleteVisitButton } from "../../features/queue";
import {
  NotesPanel,
  refreshVisits,
  useClinicTime,
  useVisit,
  VisitFacts,
} from "../../features/visits";

/** Prescriptions, reports and the follow-up (P7) keep their place until they exist. */
function Later() {
  const { t } = useTranslation(["visits", "nav"]);
  return (
    <div className="flex flex-col gap-gutter-lg">
      {(["prescriptions", "reports", "followUp"] as const).map((key) => (
        <Card key={key}>
          <CardHeader>
            <CardTitle>{t(`visits:later.${key}`)}</CardTitle>
          </CardHeader>
          <CardBody className="text-body-sm text-on-surface-variant">
            {t("nav:comingSoon.title")}
          </CardBody>
        </Card>
      ))}
    </div>
  );
}

function VisitView({ visit, receivedAt }: { visit: VisitDetail; receivedAt: number }) {
  const { t } = useTranslation("visits");
  const { date } = useClinicTime();
  const qc = useQueryClient();
  const isReception = useMe().data?.roles.includes("receptionist") ?? false;
  const [amending, setAmending] = useState(false);
  const { patient, canAddNote } = visit;
  // While consulting, `canAddNote` says that this is the visit's doctor.
  const canComplete = visit.status === "consulting" && (isReception || canAddNote);
  return (
    <>
      <CommandBar
        leading={<BackLink to={`/patients/${patient.id}?tab=visits`} label={t("back")} />}
        title={t("title", { number: formatVisitNumber(visit.visitNumber) })}
        monogram={patient.fullName}
        status={<VisitStatusBadge status={visit.status} />}
        meta={
          <>
            <Link to={`/patients/${patient.id}`} className="font-semibold text-primary">
              {patient.fullName}
            </Link>
            {` · ${date(visit.clinicDate)}`}
          </>
        }
        actions={
          <>
            {canAddNote && visit.notes.length > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                leadingIcon="edit_note"
                disabled={amending}
                onClick={() => setAmending(true)}
              >
                {t("notes.add")}
              </Button>
            ) : null}
            {canComplete ? (
              <CompleteVisitButton visit={visit} onSettled={() => void refreshVisits(qc)} />
            ) : null}
          </>
        }
      />
      <PageBody>
        <VisitFacts visit={visit} receivedAt={receivedAt} />
        <div className="grid items-start gap-gutter-lg xl:grid-cols-[minmax(0,1fr)_400px]">
          <NotesPanel
            visit={visit}
            viewOnly={isReception}
            amending={amending}
            onAmendingChange={setAmending}
          />
          <Later />
        </div>
      </PageBody>
    </>
  );
}

/** One visit: its facts and notes, for reception and doctors. */
export function VisitDetailPage() {
  const { t } = useTranslation("visits");
  const { visitId = "" } = useParams();
  const query = useVisit(visitId);
  // What is loaded stays when reading it again fails: a note may be half written.
  if (query.data) {
    return <VisitView key={visitId} visit={query.data} receivedAt={query.dataUpdatedAt} />;
  }
  return (
    <>
      <CommandBar title={t("loadingTitle")} />
      <PageBody>
        <QueryState query={query}>{() => null}</QueryState>
      </PageBody>
    </>
  );
}
