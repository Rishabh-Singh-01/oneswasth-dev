import type { ClinicHoursBlock, DoctorDetail } from "@oneswasth/shared";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { FormProblem } from "../../../components/FormProblem";
import { CommandBar } from "../../../components/layout/CommandBar";
import { PageBody } from "../../../components/layout/PageBody";
import { SaveActions } from "../../../components/SaveActions";
import { Alert } from "../../../components/ui/alert";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { TabItem, Tabs } from "../../../components/ui/tabs";
import { type DoctorDraft, type DoctorTab, useDoctorDraft } from "../use-doctor-draft";
import { DoctorProfilePanel } from "./DoctorProfilePanel";
import { DoctorSchedulePanel } from "./DoctorSchedulePanel";
import { DoctorStats } from "./DoctorStats";
import { DoctorStatusDialog } from "./DoctorStatusDialog";
import { LeaveCard } from "./LeaveCard";

const FORM_ID = "doctor";

function DoctorTabs({ tab, draft }: { tab: DoctorTab; draft: DoctorDraft }) {
  const { t } = useTranslation(["staff", "common"]);
  const unsaved = t("common:unsaved");
  return (
    <Tabs aria-label={t("staff:doctor.tabs.label")}>
      <TabItem
        asChild
        active={tab === "profile"}
        dirtyLabel={draft.profile.dirty ? unsaved : undefined}
      >
        <Link to="?tab=profile" replace>
          {t("staff:doctor.tabs.profile")}
        </Link>
      </TabItem>
      <TabItem
        asChild
        active={tab === "schedule"}
        dirtyLabel={draft.schedule.dirty ? unsaved : undefined}
        {...(draft.schedule.flagged ? { count: draft.schedule.flagged } : {})}
        countTone="warning"
      >
        <Link to="?tab=schedule" replace>
          {t("staff:doctor.tabs.schedule")}
        </Link>
      </TabItem>
    </Tabs>
  );
}

type Action = "deactivate" | "reactivate";

function StatusButton({ active, onClick }: { active: boolean; onClick: () => void }) {
  const { t } = useTranslation("staff");
  return (
    <>
      <span aria-hidden="true" className="mx-gutter-xs h-6 w-px bg-outline-variant" />
      <Button
        size="sm"
        variant={active ? "danger" : "primary"}
        leadingIcon={active ? "person_off" : "person_add"}
        onClick={onClick}
      >
        {t(active ? "deactivate.button" : "reactivate.button")}
      </Button>
    </>
  );
}

/**
 * One doctor: who they are in the command bar, one Save for the profile and the weekly schedule,
 * and both tabs kept mounted so drafts survive switching.
 */
export function DoctorEditor({
  doctor,
  hours,
  back,
  onReload,
}: {
  doctor: DoctorDetail;
  /** The clinic's opening hours. */
  hours: readonly ClinicHoursBlock[];
  /** The link back to the list. */
  back: ReactNode;
  onReload: () => void;
}) {
  const { t } = useTranslation("staff");
  const [params, setParams] = useSearchParams();
  const tab: DoctorTab = params.get("tab") === "schedule" ? "schedule" : "profile";
  const draft = useDoctorDraft(doctor, hours, (next) =>
    setParams({ tab: next }, { replace: true }),
  );
  const [action, setAction] = useState<Action | null>(null);
  const active = doctor.status === "active";
  return (
    <>
      <CommandBar
        leading={back}
        monogram={doctor.fullName}
        title={doctor.fullName}
        status={
          <Badge variant={active ? "success" : "neutral"} dot>
            {t(`status.${doctor.status}`)}
          </Badge>
        }
        meta={[doctor.specialization, doctor.registrationNumber, doctor.room]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <>
            <SaveActions
              form={FORM_ID}
              dirty={draft.dirty}
              saving={draft.saving}
              saved={draft.saved}
              onDiscard={draft.discard}
            />
            <StatusButton
              active={active}
              onClick={() => setAction(active ? "deactivate" : "reactivate")}
            />
          </>
        }
        tabs={<DoctorTabs tab={tab} draft={draft} />}
      />
      <PageBody>
        <FormProblem error={draft.error} onReload={onReload} />
        {active ? null : (
          <Alert variant="info">
            <span className="text-body-sm">
              {t("doctor.inactiveNote", { name: doctor.fullName })}
            </span>
          </Alert>
        )}
        <DoctorStats doctor={doctor} />
        <form
          id={FORM_ID}
          noValidate
          hidden={tab !== "profile"}
          onSubmit={(e) => {
            e.preventDefault();
            void draft.save();
          }}
        >
          <DoctorProfilePanel form={draft.profile.form} />
        </form>
        <div hidden={tab !== "schedule"}>
          <div className="flex flex-col gap-gutter-lg">
            <DoctorSchedulePanel schedule={draft.schedule} hours={hours} />
            <LeaveCard doctor={doctor} />
          </div>
        </div>
      </PageBody>
      <DoctorStatusDialog doctor={doctor} action={action} onClose={() => setAction(null)} />
    </>
  );
}
