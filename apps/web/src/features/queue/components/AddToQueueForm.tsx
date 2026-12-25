import { newId, type QueueBoard, type QueueVisit } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { DialogBody, DialogFooter } from "../../../components/ui/dialog";
import { RadioCard, RadioCardGroup } from "../../../components/ui/radio-card";
import { errorKey } from "../../../lib/api/client";
import { useAddToQueue, useCreateVisit } from "../api";
import { visitsOfPatient } from "../board";
import { useVisitText } from "../use-visit-text";
import { onlyDoctorId, toCreateVisit, type VisitDraft } from "../visit-draft";
import { whenSaved } from "../when-saved";
import { ClosedDayAlert } from "./ClinicDay";
import { VisitFields } from "./VisitFields";

type Ending = "completed" | "cancelled";
const ENDINGS: readonly Ending[] = ["completed", "cancelled"];

/** A visit left open on an earlier day: how did it end? */
function EarlierVisitQuestion({
  visit,
  value,
  onChange,
  tried,
}: {
  visit: QueueVisit;
  value: Ending | "";
  onChange: (to: Ending) => void;
  tried: boolean;
}) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  return (
    <div>
      <RadioCardGroup
        stacked
        legend={t("add.earlierTitle", { date: text.date(visit.clinicDate) })}
        description={t("add.earlierHelp", {
          number: text.number(visit),
          status: t(`status.${visit.status}`),
        })}
      >
        {ENDINGS.map((to) => (
          <RadioCard
            key={to}
            name="earlier"
            value={to}
            checked={value === to}
            onChange={() => onChange(to)}
            title={t(`status.${to}`)}
            description={t(`add.earlier.${to}`)}
          />
        ))}
      </RadioCardGroup>
      {tried && !value ? (
        <p role="alert" className="mt-gutter-xs text-label-sm font-normal text-error">
          {t("add.earlierRequired")}
        </p>
      ) : null}
    </div>
  );
}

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
  const { t } = useTranslation(["queue", "common", "errors"]);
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
  const error = create.error ?? add.error;
  const pending = create.isPending || add.isPending;

  const submit = () => {
    const { mode, doctorId } = draft;
    setTried(true);
    if (pending || (mode === "queue" && !doctorId) || (earlier && !ending)) {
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
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <DialogBody className="flex flex-col gap-gutter-lg">
        {board.closure ? <ClosedDayAlert closure={board.closure} canReopen /> : null}
        {error ? <Alert variant="error">{t(errorKey(error))}</Alert> : null}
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
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onCancel}>
          {t("common:cancel")}
        </Button>
        <Button type="submit" loading={pending} disabled={Boolean(board.closure)}>
          {t(draft.mode === "queue" ? "queue:add.submit" : "queue:add.submitArrived")}
        </Button>
      </DialogFooter>
    </form>
  );
}
