import { type FollowUp, REASON_MAX } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DialogForm } from "../../../components/DialogForm";
import { Dialog, DialogContent, DialogHeader } from "../../../components/ui/dialog";
import { Field } from "../../../components/ui/field";
import { whenSaved } from "../../../lib/when-saved";
import { useClinicTime } from "../../auth";
import { useCancelFollowUp } from "../api";

export function CancelFollowUpDialog({
  followUp,
  onCancelled,
  onClose,
}: {
  followUp: FollowUp;
  onCancelled: (saved: FollowUp) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation(["followUps", "common"]);
  const { date } = useClinicTime();
  const cancel = useCancelFollowUp();
  const [reason, setReason] = useState("");
  const submit = () => {
    const why = reason.trim();
    const body = { expectedVersion: followUp.version, ...(why ? { reason: why } : {}) };
    whenSaved(cancel.mutateAsync({ id: followUp.id, body }), (saved) => {
      onCancelled(saved);
      onClose();
    });
  };
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader
          icon="event_busy"
          tone="error"
          title={t("followUps:cancel.title", { name: followUp.patient.fullName })}
          description={t("followUps:cancel.help", { date: date(followUp.dueDate) })}
          closeLabel={t("common:close")}
        />
        <DialogForm
          action={cancel}
          onSubmit={submit}
          onCancel={onClose}
          submitLabel={t("followUps:cancel.confirm")}
          cancelLabel={t("followUps:cancel.keep")}
          destructive
        >
          <Field
            label={t("followUps:cancel.reason")}
            optionalLabel={t("common:optional")}
            placeholder={t("followUps:cancel.reasonPlaceholder")}
            autoComplete="off"
            maxLength={REASON_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </DialogForm>
      </DialogContent>
    </Dialog>
  );
}
