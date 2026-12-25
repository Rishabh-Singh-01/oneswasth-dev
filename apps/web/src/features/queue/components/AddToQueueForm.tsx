import { newId, type QueueBoard, type QueueVisit } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DialogForm } from "../../../components/DialogForm";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { DialogBody, DialogFooter } from "../../../components/ui/dialog";
import { whenSaved } from "../../../lib/when-saved";
import { useAddToQueue, useCreateVisit } from "../api";
import { visitsOfPatient } from "../board";
import { onlyDoctorId, toCreateVisit, type VisitDraft } from "../visit-draft";
import { ClosedDayAlert } from "./ClosedDayAlert";
import { EarlierVisitQuestion, type Ending } from "./EarlierVisitQuestion";
import { VisitFields } from "./VisitFields";

/** Adds a known patient to a queue. Someone who already arrived today keeps that visit. */
export function AddToQueueForm({
  board,
  patientId,
  onDone,
  onCancel,
}: {
  board: QueueBoard;
  patientId: string;
  onDone: (visit: QueueVisit) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation(["queue", "common"]);
  // One id per opening of the dialog, so a retry does not add the patient twice.
  const [id] = useState(newId);
  const { arrived, inQueue, earlier } = visitsOfPatient(board, patientId);
  const [draft, setDraft] = useState<VisitDraft>({
    mode: "queue",
    doctorId: arrived?.doctorId ?? onlyDoctorId(board),
    reason: "",
  });
  const [ending, setEnding] = useState<Ending | "">("");
  const [tried, setTried] = useState(false);
  const create = useCreateVisit();
  const add = useAddToQueue();
  const pending = create.isPending || add.isPending;

  const submit = () => {
    const { mode, doctorId } = draft;
    setTried(true);
    if ((mode === "queue" && !doctorId) || (earlier && !ending)) {
      return;
    }
    if (arrived) {
      const body = { expectedVersion: arrived.version, doctorId };
      whenSaved(add.mutateAsync({ visitId: arrived.id, body }), onDone);
      return;
    }
    const resolve =
      earlier && ending
        ? { visitId: earlier.id, expectedVersion: earlier.version, to: ending }
        : undefined;
    whenSaved(create.mutateAsync(toCreateVisit(draft, { id, patientId }, resolve)), onDone);
  };

  // Not once it is sent: the board can already show the visit this form has just created.
  if (inQueue && !(pending || create.isSuccess || add.isSuccess)) {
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
      action={{ isPending: pending, error: create.error ?? add.error }}
      onSubmit={submit}
      onCancel={onCancel}
      submitLabel={t(draft.mode === "queue" ? "queue:add.submit" : "queue:add.submitArrived")}
      disabled={Boolean(board.closure)}
      notice={board.closure ? <ClosedDayAlert closure={board.closure} canReopen /> : null}
    >
      {earlier ? (
        <EarlierVisitQuestion visit={earlier} value={ending} onChange={setEnding} tried={tried} />
      ) : null}
      <VisitFields
        board={board}
        draft={draft}
        modes={arrived ? ["queue"] : ["queue", "arrived"]}
        onChange={(change) => setDraft((d) => ({ ...d, ...change }))}
        tried={tried}
      />
    </DialogForm>
  );
}
