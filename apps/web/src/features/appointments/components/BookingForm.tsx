import { type Appointment, newId, REASON_MAX } from "@oneswasth/shared";
import { type ReactNode, useState } from "react";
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
/** The patient search, which belongs to the patients feature. `error`: nobody was chosen. */
export type FindPatient = (props: {
  onPick: (patient: BookingPatient) => void;
  error: string | undefined;
}) => ReactNode;

/** Who the appointment is for, once chosen. */
function ChosenPatient({ patient, onChange }: { patient: BookingPatient; onChange: () => void }) {
  const { t } = useTranslation("appointments");
  return (
    <div className="flex items-center gap-gutter-md rounded-lg border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm">
      <Avatar name={patient.fullName} size="sm" tone="soft" />
      <p className="min-w-0 flex-1">
        <span className="block text-body-sm text-on-surface-variant">{t("book.patient")}</span>
        <span className="block font-semibold wrap-break-word">{patient.fullName}</span>
      </p>
      <Button variant="ghost" size="xs" onClick={onChange}>
        {t("book.change")}
      </Button>
    </div>
  );
}

/** Books a free slot for a patient. */
export function BookingForm({
  start,
  doctors,
  today,
  findPatient,
  onBooked,
  onCancel,
}: {
  start: { patient?: BookingPatient | undefined; doctorId: string; date: string; reason: string };
  doctors: readonly BookableDoctor[];
  today: string;
  findPatient: FindPatient;
  onBooked: (appointment: Appointment) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation(["appointments", "common"]);
  // One id per form, so a retry after a lost response does not book twice.
  const [id] = useState(newId);
  const [patient, setPatient] = useState(start.patient);
  const choice = useSlotChoice(start, doctors, today);
  const [reason, setReason] = useState(start.reason);
  const [tried, setTried] = useState(false);
  const book = useBook();
  const submit = () => {
    setTried(true);
    const { doctorId, startsAt } = choice;
    if (!(patient && doctorId && startsAt)) {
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
      {patient ? (
        <ChosenPatient patient={patient} onChange={() => setPatient(undefined)} />
      ) : (
        findPatient({
          onPick: setPatient,
          error: tried ? t("appointments:book.patientRequired") : undefined,
        })
      )}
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
