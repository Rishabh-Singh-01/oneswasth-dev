import type { PatientDetail } from "@oneswasth/shared";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router";
import { BackLink } from "../../components/BackLink";
import { DueStateBadge } from "../../components/DueStateBadge";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { StatStrip } from "../../components/StatStrip";
import { Button } from "../../components/ui/button";
import { Icon } from "../../components/ui/icon";
import { TabItem, Tabs } from "../../components/ui/tabs";
import { VisitStatusBadge } from "../../components/VisitStatusBadge";
import { useClinicTime, useHasRole } from "../../features/auth";
import { useReminderChannel } from "../../features/clinic";
import {
  PatientDocuments,
  UploadDocumentButton,
  usePatientDocuments,
} from "../../features/documents";
import {
  followUpOptions,
  isDue,
  NextFollowUpCard,
  PatientFollowUps,
  usePatientFollowUps,
} from "../../features/follow-ups";
import {
  CorrectionAlerts,
  PatientOverview,
  SuggestCorrectionDialog,
  usePatient,
  usePatientText,
} from "../../features/patients";
import { AddToQueueButton, useDoctorChoices } from "../../features/queue";
import {
  TodayVisitCard,
  useTodayVisitOf,
  useVisitChoices,
  useVisitSummary,
  VisitHistory,
} from "../../features/visits";
import { cn } from "../../lib/utils";

const TABS = ["overview", "visits", "documents", "followUps"] as const;
type Tab = (typeof TABS)[number];
const isTab = (v: string | null): v is Tab => TABS.some((t) => t === v);

/** `documents`: undefined while it loads. */
function ProfileTabs({
  tab,
  due,
  documents,
}: {
  tab: Tab;
  due: number;
  documents: number | undefined;
}) {
  const { t } = useTranslation("patients");
  const counts: Partial<Record<Tab, number | string>> = {
    ...(documents ? { documents } : {}),
    ...(due ? { followUps: t("profile.due", { count: due }) } : {}),
  };
  return (
    <Tabs aria-label={t("profile.tabsLabel")}>
      {TABS.map((id) => (
        <TabItem
          key={id}
          asChild
          active={id === tab}
          countTone={id === "followUps" ? "warning" : "default"}
          {...(counts[id] === undefined ? {} : { count: counts[id] })}
        >
          <Link to={`?tab=${id}`} replace>
            {t(`profile.tabs.${id}`)}
          </Link>
        </TabItem>
      ))}
    </Tabs>
  );
}

function EditLink({ patientId, size }: { patientId: string; size: "xs" | "sm" }) {
  const { t } = useTranslation("patients");
  return (
    <Button asChild variant="secondary" size={size}>
      <Link to={`/patients/${patientId}/edit`}>
        <Icon name="edit" size={size === "xs" ? "sm" : "md"} />
        {t("profile.edit")}
      </Link>
    </Button>
  );
}

function SuggestButton({ patientId }: { patientId: string }) {
  const { t } = useTranslation("patients");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" leadingIcon="flag" onClick={() => setOpen(true)}>
        {t("profile.suggest")}
      </Button>
      <SuggestCorrectionDialog patientId={patientId} open={open} onOpenChange={setOpen} />
    </>
  );
}

function OpenTodayLink({ visitId }: { visitId: string }) {
  const { t } = useTranslation("visits");
  return (
    <Button asChild size="sm">
      <Link to={`/visits/${visitId}`}>
        <Icon name="clinical_notes" size="md" />
        {t("today.openShort")}
      </Link>
    </Button>
  );
}

/** Their active follow-ups, by due date. */
const useActiveFollowUps = (patientId: string) =>
  usePatientFollowUps(patientId, { status: "active" }).data?.pages[0]?.items ?? [];

function FollowUps({ patient }: { patient: PatientDetail }) {
  const options = followUpOptions(useDoctorChoices(), useReminderChannel());
  const { id, fullName, mobileE164 } = patient;
  return (
    <PatientFollowUps
      patient={{ id, fullName, hasMobile: Boolean(mobileE164) }}
      options={options}
    />
  );
}

function Documents({ patient }: { patient: PatientDetail }) {
  return <PatientDocuments patient={patient} options={useVisitChoices(patient.id)} />;
}

const NONE = "—";

/** What there is about the patient, before the registration details. */
function Summary({ patient }: { patient: PatientDetail }) {
  const { t } = useTranslation("patients");
  const { date } = useClinicTime();
  const visits = useVisitSummary(patient.id);
  const documents = usePatientDocuments(patient.id).data?.pages[0]?.count;
  const next = useActiveFollowUps(patient.id)[0];
  const last = visits?.lastCompleted;
  return (
    <StatStrip
      label={t("profile.stats.label")}
      stats={[
        { label: t("profile.stats.visits"), value: visits?.count ?? NONE },
        { label: t("profile.stats.lastVisit"), value: last ? date(last) : NONE },
        { label: t("profile.stats.documents"), value: String(documents ?? NONE) },
        {
          label: t("profile.stats.nextFollowUp"),
          value: next ? date(next.dueDate) : NONE,
          sub: next?.dueState ? <DueStateBadge state={next.dueState} /> : undefined,
        },
      ]}
    />
  );
}

function Overview({ patient, canEdit }: { patient: PatientDetail; canEdit: boolean }) {
  const today = useTodayVisitOf(patient.id);
  const next = useActiveFollowUps(patient.id)[0];
  return (
    <>
      <CorrectionAlerts
        patient={patient}
        canResolve={canEdit}
        action={<EditLink patientId={patient.id} size="xs" />}
      />
      <Summary patient={patient} />
      {today || next ? (
        <div className={cn("grid items-start gap-gutter-lg", today && next && "xl:grid-cols-2")}>
          {today ? <TodayVisitCard visit={today} /> : null}
          {next ? <NextFollowUpCard followUp={next} /> : null}
        </div>
      ) : null}
      <PatientOverview patient={patient} viewOnly={!canEdit} />
    </>
  );
}

function TabPanel({
  tab,
  patient,
  canEdit,
}: {
  tab: Tab;
  patient: PatientDetail;
  canEdit: boolean;
}) {
  switch (tab) {
    case "overview":
      return <Overview patient={patient} canEdit={canEdit} />;
    case "visits":
      return <VisitHistory patientId={patient.id} />;
    case "documents":
      return <Documents patient={patient} />;
    default:
      return <FollowUps patient={patient} />;
  }
}

/** One patient, for reception (who edits) and doctors (who suggest corrections). */
export function PatientProfilePage() {
  const { t } = useTranslation("patients");
  const { patientId = "" } = useParams();
  const [params] = useSearchParams();
  const requested = params.get("tab");
  const tab: Tab = isTab(requested) ? requested : "overview";
  const canEdit = useHasRole("receptionist");
  const query = usePatient(patientId);
  const text = usePatientText();
  const patient = query.data;
  const today = useTodayVisitOf(patientId);
  const due = useActiveFollowUps(patientId).filter(isDue).length;
  const documents = usePatientDocuments(patientId).data?.pages[0]?.count;
  const isHere = today !== undefined && today.status !== "completed";
  const visits = useVisitChoices(patientId);
  const upload = patient ? (
    <UploadDocumentButton variant="secondary" patient={patient} options={visits} />
  ) : null;
  const openToday = today ? <OpenTodayLink visitId={today.id} /> : null;
  const action: ReactNode = canEdit ? (
    <>
      <EditLink patientId={patientId} size="sm" />
      {upload}
      {patient ? (
        <AddToQueueButton patient={patient} secondary={Boolean(today)} showStatus={!isHere} />
      ) : null}
      {openToday}
    </>
  ) : (
    <>
      <SuggestButton patientId={patientId} />
      {upload}
      {openToday}
    </>
  );
  return (
    <>
      <CommandBar
        leading={<BackLink to={canEdit ? "/patients" : "/patient-search"} label={t("back")} />}
        title={patient?.fullName ?? t("title")}
        monogram={patient?.fullName}
        status={isHere ? <VisitStatusBadge status={today.status} /> : undefined}
        meta={
          patient
            ? [text.number(patient), text.facts(patient)].filter(Boolean).join(" · ")
            : undefined
        }
        actions={patient ? action : undefined}
        tabs={patient ? <ProfileTabs tab={tab} due={due} documents={documents} /> : undefined}
      />
      <PageBody>
        <QueryState query={query}>
          {(p) => <TabPanel tab={tab} patient={p} canEdit={canEdit} />}
        </QueryState>
      </PageBody>
    </>
  );
}
