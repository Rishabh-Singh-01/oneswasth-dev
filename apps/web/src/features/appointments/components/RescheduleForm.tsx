import { type Appointment, REASON_MAX, type UpdateAppointmentRequest } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DialogForm } from "../../../components/DialogForm";
import { Field } from "../../../components/ui/field";
import { whenSaved } from "../../../lib/when-saved";
import { useReschedule } from "../api";
import { type BookableDoctor, type SlotChoice, useSlotChoice } from "../use-slot-choice";
import { SlotFields } from "./SlotFields";

/** The request, or what is missing: a time for the new doctor or day, or any change at all. */
function changesOf(
  before: Appointment,
  { doctorId, date, startsAt }: SlotChoice,
  reasonText: string,
): { body: UpdateAppointmentRequest } | { missing: "timeRequired" | "nothing" } {
  const reason = reasonText.trim();
  const hasNewReason = reason !== (before.reason ?? "");
  const isElsewhere = doctorId !== before.doctorId || date !== before.clinicDate;
  if (!startsAt && (isElsewhere || !hasNewReason)) {
    return { missing: isElsewhere ? "timeRequired" : "nothing" };
  }
  return {
    body: {
      expectedVersion: before.version,
      ...(startsAt ? { doctorId, startsAt } : {}),
      ...(hasNewReason ? { reason: reason || null } : {}),
    },
  };
}

/** Moves an appointment to another free slot, also of another doctor, or edits its reason. */
export function RescheduleForm({
  appointment,
  doctors,
  today,
  onSaved,
  onCancel,
}: {
  appointment: Appointment;
  doctors: readonly BookableDoctor[];
  today: string;
  onSaved: (appointment: Appointment) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation(["appointments", "common"]);
  const { doctorId, clinicDate } = appointment;
  const choice = useSlotChoice({ doctorId, date: clinicDate }, doctors, today);
  const [reason, setReason] = useState(appointment.reason ?? "");
  const [tried, setTried] = useState(false);
  const save = useReschedule();
  const changes = changesOf(appointment, choice, reason);
  const submit = () => {
    setTried(true);
    if ("body" in changes) {
      whenSaved(save.mutateAsync({ id: appointment.id, body: changes.body }), onSaved);
    }
  };
  return (
    <DialogForm
      action={save}
      onSubmit={submit}
      onCancel={onCancel}
      submitLabel={t("appointments:reschedule.submit")}
    >
      <SlotFields
        choice={choice}
        doctors={doctors}
        tried={tried}
        timeError={
          tried && !save.isPending && "missing" in changes
            ? t(`appointments:reschedule.${changes.missing}`)
            : undefined
        }
        onEdit={save.reset}
      />
      <Field
        label={t("appointments:book.reason")}
        optionalLabel={t("common:optional")}
        autoComplete="off"
        maxLength={REASON_MAX}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
    </DialogForm>
  );
}
