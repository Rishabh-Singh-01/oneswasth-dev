import type { DoctorDetail } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { QueryState } from "../../../components/QueryState";
import { useDeactivationImpact, useSetDoctorStatus } from "../api";

function ImpactList({ doctorId }: { doctorId: string }) {
  const { t } = useTranslation("staff");
  const impact = useDeactivationImpact(doctorId, true);
  return (
    <QueryState query={impact}>
      {(i) => (
        <ul className="flex list-disc flex-col gap-gutter-sm pl-gutter-xl text-body-md">
          <li>{t("deactivate.blocked")}</li>
          <li>{t("deactivate.kept", { count: i.weeklyBlocksKept })}</li>
          {i.upcomingAppointments > 0 ? (
            <li>{t("deactivate.appointments", { count: i.upcomingAppointments })}</li>
          ) : null}
          {i.activeFollowUps > 0 ? (
            <li>{t("deactivate.followUps", { count: i.activeFollowUps })}</li>
          ) : null}
          {i.waitingVisits > 0 ? (
            <li className="font-label">{t("deactivate.waiting", { count: i.waitingVisits })}</li>
          ) : null}
          {i.consultingVisits > 0 ? (
            <li className="font-label">{t("deactivate.consulting")}</li>
          ) : null}
          {i.isSelf ? <li>{t("deactivate.self")}</li> : null}
          {i.setupBecomesIncomplete ? (
            <li className="font-label">{t("deactivate.lastDoctor")}</li>
          ) : null}
        </ul>
      )}
    </QueryState>
  );
}

/** Deactivate (after the impact preview) or reactivate (a single confirm) a doctor. */
export function DoctorStatusDialog({
  doctor,
  action,
  onClose,
}: {
  doctor: DoctorDetail;
  action: "deactivate" | "reactivate" | null;
  onClose: () => void;
}) {
  const { t } = useTranslation("staff");
  const change = useSetDoctorStatus(doctor.id);
  // Without an action the dialog is closed, but it still needs a text.
  const shown = action ?? "deactivate";
  return (
    <ConfirmDialog
      open={action !== null}
      onClose={() => {
        change.reset();
        onClose();
      }}
      icon={action === "reactivate" ? "person_add" : "person_off"}
      tone={action === "reactivate" ? "info" : "error"}
      title={t(`${shown}.title`, { name: doctor.fullName })}
      confirmLabel={t(`${shown}.confirm`)}
      destructive={action === "deactivate"}
      action={change}
      onConfirm={() => action && change.mutate(action, { onSuccess: onClose })}
    >
      {action === "deactivate" ? <ImpactList doctorId={doctor.id} /> : null}
      {action === "reactivate" ? <p className="text-body-md">{t("reactivate.body")}</p> : null}
    </ConfirmDialog>
  );
}
