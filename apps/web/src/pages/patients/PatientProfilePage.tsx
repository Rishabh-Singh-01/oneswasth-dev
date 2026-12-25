import type { PatientDetail } from "@oneswasth/shared";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router";
import { BackLink } from "../../components/BackLink";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { EmptyState } from "../../components/ui/empty-state";
import { Icon } from "../../components/ui/icon";
import { TabItem, Tabs } from "../../components/ui/tabs";
import { VisitStatusBadge } from "../../components/VisitStatusBadge";
import { useMe } from "../../features/auth";
import {
  CorrectionAlerts,
  PatientOverview,
  SuggestCorrectionDialog,
  usePatient,
  usePatientText,
} from "../../features/patients";
import { AddToQueueButton } from "../../features/queue";
import { TodayVisitCard, useTodayVisitOf, VisitHistory } from "../../features/visits";

const TABS = ["overview", "visits", "documents", "followUps"] as const;
type Tab = (typeof TABS)[number];
const isTab = (v: string | null): v is Tab => TABS.some((t) => t === v);

function ProfileTabs({ tab }: { tab: Tab }) {
  const { t } = useTranslation("patients");
  return (
    <Tabs aria-label={t("profile.tabsLabel")}>
      {TABS.map((id) => (
        <TabItem key={id} asChild active={id === tab}>
          <Link to={`?tab=${id}`} replace>
            {t(`profile.tabs.${id}`)}
          </Link>
        </TabItem>
      ))}
    </Tabs>
  );
}

/** Documents and follow-ups (P7) keep their place until they exist. */
function NotYet() {
  const { t } = useTranslation("nav");
  return (
    <Card>
      <EmptyState icon="construction" title={t("comingSoon.title")} body={t("comingSoon.body")} />
    </Card>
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

function Overview({ patient, canEdit }: { patient: PatientDetail; canEdit: boolean }) {
  const today = useTodayVisitOf(patient.id);
  return (
    <>
      <CorrectionAlerts
        patient={patient}
        canResolve={canEdit}
        action={<EditLink patientId={patient.id} size="xs" />}
      />
      {today ? <TodayVisitCard visit={today} /> : null}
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
    default:
      return <NotYet />;
  }
}

/** One patient, for reception (who edits) and doctors (who suggest corrections). */
export function PatientProfilePage() {
  const { t } = useTranslation("patients");
  const { patientId = "" } = useParams();
  const [params] = useSearchParams();
  const requested = params.get("tab");
  const tab: Tab = isTab(requested) ? requested : "overview";
  const canEdit = useMe().data?.roles.includes("receptionist") ?? false;
  const query = usePatient(patientId);
  const text = usePatientText();
  const patient = query.data;
  const today = useTodayVisitOf(patientId);
  const isHere = today !== undefined && today.status !== "completed";
  const openToday = today ? <OpenTodayLink visitId={today.id} /> : null;
  const action: ReactNode = canEdit ? (
    <>
      <EditLink patientId={patientId} size="sm" />
      {patient ? (
        <AddToQueueButton patient={patient} secondary={Boolean(today)} showStatus={!isHere} />
      ) : null}
      {openToday}
    </>
  ) : (
    <>
      <SuggestButton patientId={patientId} />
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
        tabs={patient ? <ProfileTabs tab={tab} /> : undefined}
      />
      <PageBody>
        <QueryState query={query}>
          {(p) => <TabPanel tab={tab} patient={p} canEdit={canEdit} />}
        </QueryState>
      </PageBody>
    </>
  );
}
