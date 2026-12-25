import {
  correctionsOf,
  type QueueBoard,
  type QueueVisit,
  type VisitStatus,
} from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DialogForm } from "../../../components/DialogForm";
import { RadioCard, RadioCardGroup } from "../../../components/ui/radio-card";
import { Switch } from "../../../components/ui/switch";
import { showToast } from "../../../lib/toast";
import { whenSaved } from "../../../lib/when-saved";
import { useCorrectVisit } from "../api";

/** What a correction does, as a key under `correct.help.*`. */
function helpKey(from: VisitStatus, to: VisitStatus) {
  if (to === "waiting") {
    return from === "consulting" ? "frontOfQueue" : "endOfQueue";
  }
  if (to === "registered") {
    return "registered";
  }
  return to;
}

/** Fixes a status that was set by mistake. Only what the visit allows is offered. */
export function CorrectVisitForm({
  board,
  visit,
  onDone,
}: {
  board: QueueBoard;
  visit: QueueVisit;
  onDone: () => void;
}) {
  const { t } = useTranslation("queue");
  const correct = useCorrectVisit();
  const options = correctionsOf({ ...visit, isEarlierDay: visit.clinicDate !== board.clinicDate });
  const [picked, setPicked] = useState<VisitStatus | undefined>(
    options.length === 1 ? options[0] : undefined,
  );
  const to = picked && options.includes(picked) ? picked : undefined;
  // The patient whose visit ended because this one started: they are probably still inside.
  const replaced = board.finished.find(
    (v) => v.id === visit.replacedVisitId && v.status === "completed",
  );
  const [reopen, setReopen] = useState(true);
  const offerReopen = to === "waiting" && visit.status === "consulting" && replaced;
  const submit = () => {
    if (!to) {
      return;
    }
    const body = {
      expectedVersion: visit.version,
      to,
      ...(offerReopen && reopen ? { reopenVisitId: replaced.id } : {}),
    };
    whenSaved(correct.mutateAsync({ visitId: visit.id, body }), () => {
      const name = visit.patient.fullName;
      showToast({ message: t("toast.corrected", { name, status: t(`status.${to}`) }) });
      onDone();
    });
  };
  return (
    <DialogForm
      action={correct}
      onSubmit={submit}
      onCancel={onDone}
      submitLabel={t("actions.correct")}
      disabled={!to}
    >
      <RadioCardGroup stacked legend={t("correct.to")}>
        {options.map((status) => (
          <RadioCard
            key={status}
            name="to"
            value={status}
            checked={status === to}
            onChange={() => setPicked(status)}
            title={t(`status.${status}`)}
            description={t(`correct.help.${helpKey(visit.status, status)}`)}
          />
        ))}
      </RadioCardGroup>
      {offerReopen ? (
        // biome-ignore lint/a11y/noLabelWithoutControl: Switch renders the input inside the label
        <label className="flex items-center gap-gutter-md text-body-md">
          <Switch checked={reopen} onChange={(e) => setReopen(e.target.checked)} />
          <span>{t("correct.reopen", { name: replaced.patient.fullName })}</span>
        </label>
      ) : null}
    </DialogForm>
  );
}
