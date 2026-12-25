import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { errorKey } from "../../../lib/api/client";
import type { RegistrationVisit } from "../use-registration-visit";
import { AddToQueueButton } from "./AddToQueueButton";

/** Today's visit while it is being saved, and when that failed. */
export function RegistrationVisitResult({ visit }: { visit: RegistrationVisit }) {
  const { t } = useTranslation(["queue", "common", "errors"]);
  const { error, saving, patient } = visit;
  if (saving) {
    return <Alert variant="info">{t("queue:today.saving")}</Alert>;
  }
  if (error) {
    return (
      <Alert
        variant="warning"
        title={t("queue:today.failedTitle")}
        action={
          <div className="flex flex-wrap gap-gutter-sm">
            <Button size="sm" variant="secondary" leadingIcon="refresh" onClick={visit.retry}>
              {t("common:retry")}
            </Button>
            {/* Another doctor, or a closed day: the dialog can change what a retry cannot. */}
            {patient ? <AddToQueueButton patient={patient} onAdded={visit.onAdded} /> : null}
          </div>
        }
      >
        {`${t(errorKey(error))} ${t("queue:today.failedHint")}`}
      </Alert>
    );
  }
  return null;
}
