import type { QueueBoard, QueueVisit } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card } from "../../../components/ui/card";
import { EmptyState } from "../../../components/ui/empty-state";
import { useServerNow } from "../../../lib/use-now";
import { useQueueActions } from "../use-queue-actions";
import { ClosedDayAlert } from "./ClinicDay";
import { DoctorQueuePanel } from "./DoctorQueuePanel";
import { ArrivedVisits, EarlierVisits, FinishedVisits } from "./OtherVisits";
import { QueueStats } from "./QueueStats";
import { type PickedVisit, VisitDialogs } from "./VisitDialogs";

/** Reception's live queue: every doctor, or the one picked in the tabs. */
export function QueueBoardView({
  board,
  receivedAt,
  doctorId,
}: {
  board: QueueBoard;
  /** When the board arrived, on this device's clock. */
  receivedAt: number;
  /** Only this doctor's queue. */
  doctorId?: string | undefined;
}) {
  const { t } = useTranslation("queue");
  const now = useServerNow(board.serverTime, receivedAt);
  const actions = useQueueActions();
  const [picked, setPicked] = useState<PickedVisit | null>(null);
  const open = (kind: PickedVisit["kind"], visit: QueueVisit) => setPicked({ kind, visit });
  const shown = <T extends { doctorId?: string | undefined }>(items: readonly T[]) =>
    doctorId ? items.filter((i) => i.doctorId === doctorId) : items;
  return (
    <>
      {board.closure ? <ClosedDayAlert closure={board.closure} canReopen /> : null}
      <QueueStats board={board} now={now} />
      <EarlierVisits board={board} actions={actions} />
      <ArrivedVisits board={board} actions={actions} open={open} />
      {board.doctors.length === 0 ? (
        <Card>
          <EmptyState
            icon="stethoscope"
            title={t("doctor.noneTitle")}
            body={t("doctor.noneBody")}
          />
        </Card>
      ) : null}
      {shown(board.doctors).map((doctor) => (
        <DoctorQueuePanel
          key={doctor.doctorId}
          doctor={doctor}
          now={now}
          actions={actions}
          open={open}
        />
      ))}
      <FinishedVisits board={board} visits={shown(board.finished)} actions={actions} open={open} />
      <VisitDialogs
        board={board}
        picked={picked}
        actions={actions}
        onClose={() => setPicked(null)}
      />
    </>
  );
}
