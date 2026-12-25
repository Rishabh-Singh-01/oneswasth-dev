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
import { useMe } from "../../features/auth";
import {
  CorrectionAlerts,
  PatientOverview,
  SuggestCorrectionDialog,
  usePatient,
  usePatientText,
} from "../../features/patients";
import { AddToQueueButton } from "../../features/queue";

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

/** Visit history (P5), documents and follow-ups (P7) keep their place until they exist. */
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

function Overview({ patient, canEdit }: { patient: PatientDetail; canEdit: boolean }) {
  return (
    <>
      <CorrectionAlerts
        patient={patient}
        canResolve={canEdit}
        action={<EditLink patientId={patient.id} size="xs" />}
      />
      <PatientOverview patient={patient} viewOnly={!canEdit} />
    </>
  );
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
  const action: ReactNode = canEdit ? (
    <>
      <EditLink patientId={patientId} size="sm" />
      {patient ? <AddToQueueButton patient={patient} /> : null}
    </>
  ) : (
    <SuggestButton patientId={patientId} />
  );
  return (
    <>
      <CommandBar
        leading={<BackLink to={canEdit ? "/patients" : "/patient-search"} label={t("back")} />}
        title={patient?.fullName ?? t("title")}
        monogram={patient?.fullName}
        meta={patient ? `${text.number(patient)} · ${text.facts(patient)}` : undefined}
        actions={patient ? action : undefined}
        tabs={patient ? <ProfileTabs tab={tab} /> : undefined}
      />
      <PageBody>
        <QueryState query={query}>
          {(p) => (tab === "overview" ? <Overview patient={p} canEdit={canEdit} /> : <NotYet />)}
        </QueryState>
      </PageBody>
    </>
  );
}
