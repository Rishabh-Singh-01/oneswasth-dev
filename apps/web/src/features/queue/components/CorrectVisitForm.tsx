import {
  correctionsOf,
  type QueueBoard,
  type QueueVisit,
  type VisitStatus,
} from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { DialogBody, DialogFooter } from "../../../components/ui/dialog";
import { RadioCard, RadioCardGroup } from "../../../components/ui/radio-card";
import { Switch } from "../../../components/ui/switch";
import { errorKey } from "../../../lib/api/client";
import { showToast } from "../../../lib/toast";
import { useCorrectVisit } from "../api";
import { whenSaved } from "../when-saved";

/** What a correction does, as a key under `queue:correct.help.*`. */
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
  const { t } = useTranslation(["queue", "common", "errors"]);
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
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!to || correct.isPending) {
          return;
        }
        const body = {
          expectedVersion: visit.version,
          to,
          ...(offerReopen && reopen ? { reopenVisitId: replaced.id } : {}),
        };
        whenSaved(correct.mutateAsync({ visitId: visit.id, body }), () => {
          const name = visit.patient.fullName;
          const status = t(`queue:status.${to}`);
          showToast({ message: t("queue:toast.corrected", { name, status }) });
          onDone();
        });
      }}
    >
      <DialogBody className="flex flex-col gap-gutter-lg">
        {correct.error ? <Alert variant="error">{t(errorKey(correct.error))}</Alert> : null}
        <RadioCardGroup stacked legend={t("queue:correct.to")}>
          {options.map((status) => (
            <RadioCard
              key={status}
              name="to"
              value={status}
              checked={status === to}
              onChange={() => setPicked(status)}
              title={t(`queue:status.${status}`)}
              description={t(`queue:correct.help.${helpKey(visit.status, status)}`)}
            />
          ))}
        </RadioCardGroup>
        {offerReopen ? (
          // biome-ignore lint/a11y/noLabelWithoutControl: Switch renders the input inside the label
          <label className="flex items-center gap-gutter-md text-body-md">
            <Switch checked={reopen} onChange={(e) => setReopen(e.target.checked)} />
            <span>{t("queue:correct.reopen", { name: replaced.patient.fullName })}</span>
          </label>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onDone}>
          {t("common:cancel")}
        </Button>
        <Button type="submit" disabled={!to} loading={correct.isPending}>
          {t("queue:actions.correct")}
        </Button>
      </DialogFooter>
    </form>
  );
}
