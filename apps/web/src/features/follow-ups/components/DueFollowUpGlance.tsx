import { useTranslation } from "react-i18next";
import { DueStateBadge } from "../../../components/DueStateBadge";
import { usePatientFollowUps } from "../api";
import { isDue } from "../follow-up";

/** The follow-up that is due for the patient in consultation. Nothing without one. */
export function DueFollowUpGlance({ patientId }: { patientId: string }) {
  const { t } = useTranslation("followUps");
  const active = usePatientFollowUps(patientId, { status: "active" }).data?.pages[0]?.items ?? [];
  const due = active.find(isDue);
  if (!due?.dueState) {
    return null;
  }
  return (
    <div className="flex flex-col gap-0.5">
      <p className="flex items-center gap-gutter-sm text-body-sm text-on-surface-variant">
        {t("visit.title")}
        <DueStateBadge state={due.dueState} />
      </p>
      <p className="wrap-break-word text-body-sm">{due.instructions ?? t("row.noInstructions")}</p>
    </div>
  );
}
