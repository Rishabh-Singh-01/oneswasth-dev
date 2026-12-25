import { type Appointment, newId, REASON_MAX } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DialogForm } from "../../../components/DialogForm";
import { Avatar } from "../../../components/ui/avatar";
import { Button } from "../../../components/ui/button";
import { Field } from "../../../components/ui/field";
import { whenSaved } from "../../../lib/when-saved";
import { useBook } from "../api";
import { type BookableDoctor, useSlotChoice } from "../use-slot-choice";
import { SlotFields } from "./SlotFields";

export type BookingPatient = { id: string; fullName: string };

/** Books a free slot for a known patient. */
export function BookingForm({
  patient,
  start,
  doctors,
  today,
  onChangePatient,
  onBooked,
  onCancel,
}: {
  patient: BookingPatient;
  start: { doctorId: string; date: string; reason: string };
  doctors: readonly BookableDoctor[];
  today: string;
  onChangePatient: () => void;
  onBooked: (appointment: Appointment) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation(["appointments", "common"]);
  // One id per form, so a retry after a lost response does not book twice.
  const [id] = useState(newId);
  const choice = useSlotChoice(start, doctors, today);
  const [reason, setReason] = useState(start.reason);
  const [tried, setTried] = useState(false);
  const book = useBook();
  const submit = () => {
    setTried(true);
    const { doctorId, startsAt } = choice;
    if (!(doctorId && startsAt)) {
      return;
    }
    const why = reason.trim();
    const body = { id, patientId: patient.id, doctorId, startsAt, ...(why ? { reason: why } : {}) };
    whenSaved(book.mutateAsync(body), onBooked);
  };
  return (
    <DialogForm
      action={book}
      onSubmit={submit}
      onCancel={onCancel}
      submitLabel={t("appointments:book.submit")}
    >
      <div className="flex items-center gap-gutter-md rounded-lg border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm">
        <Avatar name={patient.fullName} size="sm" tone="soft" />
        <p className="min-w-0 flex-1">
          <span className="block text-body-sm text-on-surface-variant">
            {t("appointments:book.patient")}
          </span>
          <span className="block font-semibold wrap-break-word">{patient.fullName}</span>
        </p>
        <Button variant="ghost" size="xs" onClick={onChangePatient}>
          {t("appointments:book.change")}
        </Button>
      </div>
      <SlotFields
        choice={choice}
        doctors={doctors}
        tried={tried}
        timeError={
          tried && !choice.startsAt && !book.isPending
            ? t("appointments:book.timeRequired")
            : undefined
        }
        onEdit={book.reset}
      />
      <Field
        label={t("appointments:book.reason")}
        optionalLabel={t("common:optional")}
        placeholder={t("appointments:book.reasonPlaceholder")}
        autoComplete="off"
        maxLength={REASON_MAX}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
    </DialogForm>
  );
}
