import type { PatientDetail } from "@oneswasth/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { errorKey } from "../../../lib/api/client";
import { useResolveCorrection } from "../api";
import { usePatientText } from "../use-patient-text";

/** Mark as done / Dismiss for one suggestion. */
export function CorrectionActions({
  correctionId,
  children,
}: {
  correctionId: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation(["patients", "errors"]);
  const resolve = useResolveCorrection();
  const send = (action: "apply" | "dismiss") => resolve.mutate({ correctionId, action });
  return (
    <div className="flex flex-wrap items-center justify-end gap-gutter-sm">
      {resolve.error ? (
        <p role="alert" className="text-body-sm text-error">
          {t(errorKey(resolve.error))}
        </p>
      ) : null}
      {children}
      <Button
        size="xs"
        variant="secondary"
        disabled={resolve.isPending}
        onClick={() => send("apply")}
      >
        {t("patients:corrections.done")}
      </Button>
      <Button
        size="xs"
        variant="ghost"
        disabled={resolve.isPending}
        onClick={() => send("dismiss")}
      >
        {t("patients:corrections.dismiss")}
      </Button>
    </div>
  );
}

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
