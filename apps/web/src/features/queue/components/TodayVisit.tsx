import { useTranslation } from "react-i18next";
import { SettingsPanel, SettingsRow } from "../../../components/layout/SettingsPanel";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { errorKey } from "../../../lib/api/client";
import type { TodayVisit } from "../use-today-visit";
import { AddToQueueButton } from "./AddToQueueButton";
import { ClosedDayAlert } from "./ClinicDay";
import { VisitFields } from "./VisitFields";

/** The registration form's last section: does the new patient see a doctor today? */
export function TodayVisitSection({ today }: { today: TodayVisit }) {
  const { t } = useTranslation("queue");
  const { board } = today;
  if (!board) {
    return null; // The queue could not be read: registering still works.
  }
  if (board.closure) {
    return <ClosedDayAlert closure={board.closure} canReopen />;
  }
  return (
    <SettingsPanel>
      <SettingsRow title={t("today.title")} help={t("today.help")}>
        <VisitFields
          board={board}
          draft={today.draft}
          modes={["queue", "arrived", "none"]}
          onChange={today.change}
          tried={today.tried}
        />
      </SettingsRow>
    </SettingsPanel>
  );
}

/** What became of today's visit, once the patient is registered. */
export function TodayVisitResult({ today }: { today: TodayVisit }) {
  const { t } = useTranslation(["queue", "common", "errors"]);
  const { visit, error, saving, patient } = today;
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
            <Button size="sm" variant="secondary" leadingIcon="refresh" onClick={today.retry}>
              {t("common:retry")}
            </Button>
            {/* Another doctor, or a closed day: the dialog can change what a retry cannot. */}
            {patient ? <AddToQueueButton patient={patient} onAdded={today.onAdded} /> : null}
          </div>
        }
      >
        {`${t(errorKey(error))} ${t("queue:today.failedHint")}`}
      </Alert>
    );
  }
  if (!visit) {
    return null;
  }
  const doctor = visit.doctorName ?? "";
  return (
    <Alert variant="success">
      {visit.status === "waiting" ? t("queue:today.added", { doctor }) : t("queue:today.arrived")}
    </Alert>
  );
}
