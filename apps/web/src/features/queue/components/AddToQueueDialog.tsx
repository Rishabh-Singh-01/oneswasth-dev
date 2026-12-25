import type { QueueVisit } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { Dialog, DialogContent, DialogHeader } from "../../../components/ui/dialog";
import { showToast } from "../../../lib/toast";
import { useBoard } from "../api";
import { AddToQueueForm } from "./AddToQueueForm";

/** The patient a visit is for: any object with an id and a name. */
export type VisitFor = { id: string; fullName: string };

export function AddToQueueDialog({
  patient,
  onClose,
  onAdded,
}: {
  patient: VisitFor;
  onClose: () => void;
  onAdded?: ((visit: QueueVisit) => void) | undefined;
}) {
  const { t } = useTranslation(["queue", "common"]);
  const board = useBoard();
  const done = (visit: QueueVisit) => {
    const name = patient.fullName;
    showToast({
      message:
        visit.status === "waiting"
          ? t("queue:toast.added", { name, doctor: visit.doctorName ?? "" })
          : t("queue:toast.arrived", { name }),
    });
    onClose();
    onAdded?.(visit);
  };
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader
          icon="format_list_numbered"
          title={t("queue:add.title", { name: patient.fullName })}
          description={t("queue:add.help")}
          closeLabel={t("common:close")}
        />
        <QueryState query={board} keepData>
          {(loaded) => (
            <AddToQueueForm
              board={loaded}
              patientId={patient.id}
              onDone={done}
              onCancel={onClose}
            />
          )}
        </QueryState>
      </DialogContent>
    </Dialog>
  );
}
