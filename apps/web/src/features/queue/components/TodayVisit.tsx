import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { SettingsPanel, SettingsRow } from "../../../components/layout/SettingsPanel";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { errorKey } from "../../../lib/api/client";
import { useBoard } from "../api";
import type { TodayVisit } from "../use-today-visit";
import { useVisitText } from "../use-visit-text";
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

/** Today's visit while it is being saved, and when that failed. */
export function TodayVisitResult({ today }: { today: TodayVisit }) {
  const { t } = useTranslation(["queue", "common", "errors"]);
  const { error, saving, patient } = today;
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
  return null;
}

/** Where the new patient waits now, under "is registered". */
export function TodayVisitAdded({ today }: { today: TodayVisit }) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  const board = useBoard().data;
  const { visit } = today;
  if (!visit) {
    return null;
  }
  const number = text.number(visit);
  if (visit.status !== "waiting") {
    return t("today.arrived", { number });
  }
  const doctor = visit.doctorName ?? "";
  const queue = board?.doctors.find((d) => d.doctorId === visit.doctorId)?.waiting ?? [];
  const rank = queue.findIndex((v) => v.id === visit.id) + 1;
  return rank > 0
    ? t("today.addedAt", { doctor, rank, number })
    : t("today.added", { doctor, number });
}

/** From the registration to the queue the new patient is in. */
export function ViewQueueLink({ today }: { today: TodayVisit }) {
  const { t } = useTranslation("queue");
  return today.visit ? (
    <Button asChild variant="secondary" size="sm">
      <Link to="/queue">{t("today.viewQueue")}</Link>
    </Button>
  ) : null;
}
