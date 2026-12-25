import { type Appointment, newId, type QueueVisit } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DialogForm } from "../../components/DialogForm";
import { Dialog, DialogContent, DialogHeader } from "../../components/ui/dialog";
import { useArrive } from "../../features/appointments";
import { EarlierVisitQuestion, type Ending } from "../../features/queue";
import { whenSaved } from "../../lib/when-saved";

/** Confirms an arrival when a visit of an earlier day is still open: how did that one end? */
export function ArrivalDialog({
  appointment,
  earlier,
  onArrived,
  onClose,
}: {
  appointment: Appointment;
  earlier: QueueVisit;
  onArrived: (appointment: Appointment) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation(["appointments", "common"]);
  // One id per opening of the dialog, so a retry does not create two visits.
  const [visitId] = useState(newId);
  const [ending, setEnding] = useState<Ending | "">("");
  const [tried, setTried] = useState(false);
  const arrive = useArrive();
  const submit = () => {
    setTried(true);
    if (!ending) {
      return;
    }
    const body = {
      visitId,
      expectedVersion: appointment.version,
      resolveEarlier: { visitId: earlier.id, expectedVersion: earlier.version, to: ending },
    };
    whenSaved(arrive.mutateAsync({ id: appointment.id, body }), (saved) => {
      onArrived(saved);
      onClose();
    });
  };
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader
          icon="how_to_reg"
          title={t("appointments:arrival.askTitle", { name: appointment.patient.fullName })}
          description={t("appointments:arrival.askBody")}
          closeLabel={t("common:close")}
        />
        <DialogForm
          action={arrive}
          onSubmit={submit}
          onCancel={onClose}
          submitLabel={t("appointments:actions.arrive")}
        >
          <EarlierVisitQuestion visit={earlier} value={ending} onChange={setEnding} tried={tried} />
        </DialogForm>
      </DialogContent>
    </Dialog>
  );
}
