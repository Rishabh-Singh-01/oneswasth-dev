import type { DoctorQueue, QueueBoard, QueueVisit } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DialogForm } from "../../../components/DialogForm";
import { whenSaved } from "../../../lib/when-saved";
import { useReassign } from "../api";
import { DoctorSelect } from "./DoctorSelect";

/** Moves a waiting patient to the end of another doctor's queue. */
export function ReassignForm({
  board,
  visit,
  onReassigned,
  onDone,
}: {
  board: QueueBoard;
  visit: QueueVisit;
  onReassigned: (visit: QueueVisit, from: DoctorQueue | undefined) => void;
  onDone: () => void;
}) {
  const { t } = useTranslation("queue");
  const reassign = useReassign();
  const [doctorId, setDoctorId] = useState("");
  const [tried, setTried] = useState(false);
  const others = board.doctors.filter((d) => d.doctorId !== visit.doctorId);
  const submit = () => {
    setTried(true);
    if (!doctorId) {
      return;
    }
    const body = { expectedVersion: visit.version, doctorId };
    whenSaved(reassign.mutateAsync({ visitId: visit.id, body }), (moved) => {
      const from = board.doctors.find((d) => d.doctorId === visit.doctorId);
      onReassigned(moved, from);
      onDone();
    });
  };
  return (
    <DialogForm
      action={reassign}
      onSubmit={submit}
      onCancel={onDone}
      submitLabel={t("actions.reassign")}
      cancelLabel={t("reassign.keep")}
    >
      <DoctorSelect
        label={t("reassign.to")}
        doctors={others}
        value={doctorId}
        onChange={setDoctorId}
        error={tried && !doctorId ? t("add.doctorRequired") : undefined}
      />
    </DialogForm>
  );
}
