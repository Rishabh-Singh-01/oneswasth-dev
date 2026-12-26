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
import { VisitStatusBadge } from "../../components/VisitStatusBadge";
import { useClinicTime, useHasRole } from "../../features/auth";
import { useReminderChannel } from "../../features/clinic";
import { UploadDocumentButton, VisitDocumentsCard } from "../../features/documents";
import { followUpOptions, VisitFollowUpCard } from "../../features/follow-ups";
import { CompleteVisitButton, useDoctorChoices, useVisitText } from "../../features/queue";
import {
  NotesPanel,
  refreshVisits,
  useVisit,
  useVisitChoices,
  VisitFacts,
} from "../../features/visits";

/** What the visit left behind: prescriptions, reports and the follow-up. */
function VisitRecords({ visit }: { visit: VisitDetail }) {
  const { patient, doctorId, doctorName } = visit;
  const options = useVisitChoices(patient.id);
  const followUps = followUpOptions(useDoctorChoices(), useReminderChannel());
  const canAdd = visit.status !== "cancelled";
  return (
    <div className="flex flex-col gap-gutter-lg">
      {(["prescription", "medical_report"] as const).map((kind) => (
        <VisitDocumentsCard
          key={kind}
          kind={kind}
          patient={patient}
          visitId={visit.id}
          canAdd={canAdd}
          options={options}
        />
      ))}
      <VisitFollowUpCard
        patient={patient}
        visitId={visit.id}
        doctor={doctorId ? { doctorId, fullName: doctorName ?? "" } : undefined}
        canAdd={canAdd}
        options={followUps}
      />
    </div>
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
  const facts = [text.ageGender(visit), `${date(visit.clinicDate)}, ${time(visit.registeredAt)}`];
  // While consulting, `canAddNote` says that this is the visit's doctor.
  const choices = useVisitChoices(patient.id);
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
            {visit.status === "cancelled" ? null : (
              <UploadDocumentButton
                variant="secondary"
                patient={patient}
                start={{ visitId: visit.id }}
                options={choices}
              />
            )}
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
          <VisitRecords visit={visit} />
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
