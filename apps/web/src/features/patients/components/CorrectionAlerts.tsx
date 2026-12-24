import type { PatientDetail } from "@oneswasth/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { usePatientText } from "../use-patient-text";
import { CorrectionActions } from "./CorrectionActions";

/** The patient's open suggestions. Reception resolves them; a doctor only sees that they are open. */
export function CorrectionAlerts({
  patient,
  canResolve,
  action,
}: {
  patient: PatientDetail;
  canResolve: boolean;
  /** An extra action before Mark as done, e.g. Edit registration. */
  action?: ReactNode;
}) {
  const { t } = useTranslation("patients");
  const text = usePatientText();
  return patient.openCorrections.map((c) => (
    <Alert
      key={c.id}
      variant="info"
      icon="edit_note"
      title={t("corrections.alertTitle")}
      action={
        canResolve ? <CorrectionActions correctionId={c.id}>{action}</CorrectionActions> : undefined
      }
    >
      <p className="whitespace-pre-line break-words">{c.note}</p>
      <p className="text-body-sm">
        {t("corrections.byLine", { name: c.suggestedBy, date: text.date(c.suggestedAt) })}
      </p>
      {canResolve ? null : <p className="text-body-sm">{t("corrections.sent")}</p>}
    </Alert>
  ));
}
