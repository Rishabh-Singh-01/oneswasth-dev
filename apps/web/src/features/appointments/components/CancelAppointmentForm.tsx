import { type Appointment, REASON_MAX } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DialogForm } from "../../../components/DialogForm";
import { Field } from "../../../components/ui/field";
import { whenSaved } from "../../../lib/when-saved";
import { useCancelAppointment } from "../api";

export function CancelAppointmentForm({
  appointment,
  onCancelled,
  onCancel,
}: {
  appointment: Appointment;
  onCancelled: (appointment: Appointment) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation(["appointments", "common"]);
  const cancel = useCancelAppointment();
  const [reason, setReason] = useState("");
  const submit = () => {
    const why = reason.trim();
    const body = { expectedVersion: appointment.version, ...(why ? { reason: why } : {}) };
    whenSaved(cancel.mutateAsync({ id: appointment.id, body }), onCancelled);
  };
  return (
    <DialogForm
      action={cancel}
      onSubmit={submit}
      onCancel={onCancel}
      submitLabel={t("appointments:cancel.confirm")}
      cancelLabel={t("appointments:cancel.keep")}
      destructive
    >
      <Field
        label={t("appointments:cancel.reason")}
        optionalLabel={t("common:optional")}
        placeholder={t("appointments:cancel.reasonPlaceholder")}
        autoComplete="off"
        maxLength={REASON_MAX}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
    </DialogForm>
  );
}
