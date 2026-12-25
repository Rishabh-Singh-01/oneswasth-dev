import type { DoctorQueue, QueueBoard, QueueVisit } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { DialogBody, DialogFooter } from "../../../components/ui/dialog";
import { errorKey } from "../../../lib/api/client";
import { useReassign } from "../api";
import { whenSaved } from "../when-saved";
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
  const { t } = useTranslation(["queue", "errors"]);
  const reassign = useReassign();
  const [doctorId, setDoctorId] = useState("");
  const [tried, setTried] = useState(false);
  const others = board.doctors.filter((d) => d.doctorId !== visit.doctorId);
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!doctorId || reassign.isPending) {
          return;
        }
        const body = { expectedVersion: visit.version, doctorId };
        whenSaved(reassign.mutateAsync({ visitId: visit.id, body }), (moved) => {
          onReassigned(
            moved,
            board.doctors.find((d) => d.doctorId === visit.doctorId),
          );
          onDone();
        });
      }}
    >
      <DialogBody className="flex flex-col gap-gutter-lg">
        {reassign.error ? <Alert variant="error">{t(errorKey(reassign.error))}</Alert> : null}
        <DoctorSelect
          label={t("queue:reassign.to")}
          doctors={others}
          value={doctorId}
          onChange={setDoctorId}
          error={tried && !doctorId ? t("queue:add.doctorRequired") : undefined}
        />
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onDone}>
          {t("queue:reassign.keep")}
        </Button>
        <Button type="submit" loading={reassign.isPending}>
          {t("queue:actions.reassign")}
        </Button>
      </DialogFooter>
    </form>
  );
}
