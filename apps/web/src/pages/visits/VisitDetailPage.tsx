import { formatVisitNumber, type VisitDetail } from "@oneswasth/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { BackLink } from "../../components/BackLink";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { SavedState, useSavedMessage } from "../../components/SavedState";
import { Button } from "../../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../../components/ui/card";
import { VisitStatusBadge } from "../../components/VisitStatusBadge";
import { useClinicTime, useHasRole } from "../../features/auth";
import { useReminderChannel } from "../../features/clinic";
import { followUpOptions, VisitFollowUpCard } from "../../features/follow-ups";
import { CompleteVisitButton, useDoctorChoices, useVisitText } from "../../features/queue";
import { NotesPanel, refreshVisits, useVisit, VisitFacts } from "../../features/visits";

/** Prescriptions and reports keep their place until they exist. */
function Later() {
  const { t } = useTranslation(["visits", "nav"]);
  return (
    <>
      {(["prescriptions", "reports"] as const).map((key) => (
        <Card key={key}>
          <CardHeader>
            <CardTitle>{t(`visits:later.${key}`)}</CardTitle>
          </CardHeader>
          <CardBody className="text-body-sm text-on-surface-variant">
            {t("nav:comingSoon.title")}
          </CardBody>
        </Card>
      ))}
    </>
  );
}

function VisitView({ visit, receivedAt }: { visit: VisitDetail; receivedAt: number }) {
  const { t } = useTranslation("visits");
  const { date, time } = useClinicTime();
  const text = useVisitText();
  const qc = useQueryClient();
  const isReception = useHasRole("receptionist");
  const [amending, setAmending] = useState(false);
  const [saved, showSaved] = useSavedMessage();
  const { patient, canAddNote } = visit;
  const followUps = followUpOptions(useDoctorChoices(), useReminderChannel());
  const facts = [text.ageGender(visit), `${date(visit.clinicDate)}, ${time(visit.registeredAt)}`];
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
            <Link
              to={`/patients/${patient.id}`}
              className="font-medium text-primary hover:underline"
            >
              {patient.fullName}
            </Link>
            {["", ...facts.filter(Boolean)].join(" · ")}
          </>
        }
        actions={
          <>
            <span role="status" className="inline-flex">
              {saved ? <SavedState>{saved}</SavedState> : null}
            </span>
            {canComplete ? (
              <CompleteVisitButton
                visit={visit}
                own={canAddNote}
                onSettled={() => void refreshVisits(qc)}
              />
            ) : null}
            {canAddNote && visit.notes.length > 0 ? (
              <Button
                size="sm"
                leadingIcon="edit_note"
                disabled={amending}
                onClick={() => setAmending(true)}
              >
                {t("notes.add")}
              </Button>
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
            onSaved={showSaved}
          />
          <div className="flex flex-col gap-gutter-lg">
            <Later />
            <VisitFollowUpCard
              patient={patient}
              visitId={visit.id}
              doctor={
                visit.doctorId
                  ? { doctorId: visit.doctorId, fullName: visit.doctorName ?? "" }
                  : undefined
              }
              canAdd={visit.status !== "cancelled"}
              options={followUps}
            />
          </div>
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
        <QueryState query={query} />
      </PageBody>
    </>
  );
}
