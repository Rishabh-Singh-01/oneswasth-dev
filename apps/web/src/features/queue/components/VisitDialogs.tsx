import type { QueueBoard, QueueVisit } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogHeader } from "../../../components/ui/dialog";
import type { QueueActions } from "../use-queue-actions";
import { useVisitText } from "../use-visit-text";
import { CancelVisitForm } from "./CancelVisitForm";
import { CorrectVisitForm } from "./CorrectVisitForm";
import { ReassignForm } from "./ReassignForm";

type Kind = "reassign" | "cancel" | "correct";
export type PickedVisit = { kind: Kind; visit: QueueVisit };
export type OpenVisitDialog = (kind: Kind, visit: QueueVisit) => void;

const HEADER = {
  reassign: { icon: "swap_horiz", tone: "info" },
  cancel: { icon: "event_busy", tone: "error" },
  correct: { icon: "history", tone: "warning" },
} as const;

const visitsOn = (board: QueueBoard): QueueVisit[] => [
  ...board.arrived,
  ...board.earlier,
  ...board.finished,
  ...board.doctors.flatMap((d) => [...(d.consulting ? [d.consulting] : []), ...d.waiting]),
];

/** Reassign, cancel and correct for the visit picked on the board. */
export function VisitDialogs({
  board,
  picked,
  actions,
  onClose,
}: {
  board: QueueBoard;
  picked: PickedVisit | null;
  actions: QueueActions;
  onClose: () => void;
}) {
  const { t } = useTranslation(["queue", "common"]);
  const text = useVisitText();
  if (!picked) {
    return null;
  }
  const { kind } = picked;
  // The visit as it is now: after a refusal the next try must send the current version.
  const visit = visitsOn(board).find((v) => v.id === picked.visit.id) ?? picked.visit;
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader
          {...HEADER[kind]}
          title={t(`queue:${kind}.title`, { name: visit.patient.fullName })}
          description={t(`queue:${kind}.body`, {
            number: text.number(visit),
            status: t(`queue:status.${visit.status}`),
          })}
          closeLabel={t("common:close")}
        />
        {kind === "reassign" ? (
          <ReassignForm
            board={board}
            visit={visit}
            onReassigned={actions.reassigned}
            onDone={onClose}
          />
        ) : null}
        {kind === "cancel" ? (
          <CancelVisitForm visit={visit} onCancelled={actions.cancelled} onDone={onClose} />
        ) : null}
        {kind === "correct" ? (
          <CorrectVisitForm board={board} visit={visit} onDone={onClose} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
