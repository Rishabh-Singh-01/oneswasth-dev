import { type QueueVisit, REASON_MAX } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DialogForm } from "../../../components/DialogForm";
import { Field } from "../../../components/ui/field";
import { whenSaved } from "../../../lib/when-saved";
import { useCancelVisit } from "../api";

export function CancelVisitForm({
  visit,
  onCancelled,
  onDone,
}: {
  visit: QueueVisit;
  onCancelled: (visit: QueueVisit) => void;
  onDone: () => void;
}) {
  const { t } = useTranslation(["queue", "common"]);
  const cancel = useCancelVisit();
  const [reason, setReason] = useState("");
  const submit = () => {
    const why = reason.trim();
    const body = { expectedVersion: visit.version, ...(why ? { reason: why } : {}) };
    whenSaved(cancel.mutateAsync({ visitId: visit.id, body }), (cancelled) => {
      onCancelled(cancelled);
      onDone();
    });
  };
  return (
    <DialogForm
      action={cancel}
      onSubmit={submit}
      onCancel={onDone}
      submitLabel={t("queue:cancel.confirm")}
      cancelLabel={t("queue:cancel.keep")}
      destructive
    >
      <Field
        label={t("queue:cancel.reason")}
        optionalLabel={t("common:optional")}
        placeholder={t("queue:cancel.reasonPlaceholder")}
        autoComplete="off"
        maxLength={REASON_MAX}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
    </DialogForm>
  );
}
