import type { FollowUp, QueueBoard, QueueVisit } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { DialogForm } from "../../../components/DialogForm";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { DialogBody, DialogFooter } from "../../../components/ui/dialog";
import { useVisitForm } from "../use-visit-form";
import { AppointmentQuestion } from "./AppointmentQuestion";
import { ClosedDayAlert } from "./ClosedDayAlert";
import { EarlierVisitQuestion } from "./EarlierVisitQuestion";
import { FollowUpQuestion } from "./FollowUpQuestion";
import { VisitFields } from "./VisitFields";

/** Adds a known patient to a queue. Someone who already arrived today keeps that visit. */
export function AddToQueueForm({
  board,
  patientId,
  followUps,
  onDone,
  onCancel,
}: {
  board: QueueBoard;
  patientId: string;
  followUps: readonly FollowUp[];
  onDone: (visit: QueueVisit) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation(["queue", "common"]);
  const form = useVisitForm(board, patientId, followUps, onDone);
  const { inQueue, earlier, draft, tried } = form;
  if (inQueue) {
    return (
      <>
        <DialogBody>
          <Alert variant="info">
            {t("queue:add.already", {
              doctor: inQueue.doctorName ?? "",
              status: t(`queue:status.${inQueue.status}`),
            })}
          </Alert>
        </DialogBody>
        <DialogFooter>
          <Button onClick={onCancel}>{t("common:close")}</Button>
        </DialogFooter>
      </>
    );
  }
  return (
    <DialogForm
      action={form.action}
      onSubmit={form.submit}
      onCancel={onCancel}
      submitLabel={t(draft.mode === "queue" ? "queue:add.submit" : "queue:add.submitArrived")}
      disabled={Boolean(board.closure)}
      notice={board.closure ? <ClosedDayAlert closure={board.closure} canReopen /> : null}
    >
      <AppointmentQuestion
        appointments={form.expected}
        value={form.cameFor}
        onChange={form.choose}
      />
      <FollowUpQuestion {...form.followUpQuestion} />
      {earlier ? (
        <EarlierVisitQuestion
          visit={earlier}
          value={form.ending}
          onChange={form.setEnding}
          tried={tried}
        />
      ) : null}
      <VisitFields
        board={board}
        draft={draft}
        modes={form.arrived ? ["queue"] : ["queue", "arrived"]}
        onChange={form.change}
        tried={tried}
      />
    </DialogForm>
  );
}
