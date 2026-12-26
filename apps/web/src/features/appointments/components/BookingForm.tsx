import { type Appointment, type FollowUpRef, newId, REASON_MAX } from "@oneswasth/shared";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChosenPatient } from "../../../components/ChosenPatient";
import { DialogForm } from "../../../components/DialogForm";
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

/** Books a free slot for a patient. */
export function BookingForm({
  start,
  doctors,
  today,
  findPatient,
  onBooked,
  onCancel,
}: {
  start: {
    patient?: BookingPatient | undefined;
    doctorId: string;
    date: string;
    reason: string;
    /** Booked from this follow-up: the patient is fixed. */
    followUp?: FollowUpRef | undefined;
  };
  doctors: readonly BookableDoctor[];
  today: string;
  findPatient?: FindPatient | undefined;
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
    const body = {
      id,
      patientId: patient.id,
      doctorId,
      startsAt,
      ...(why ? { reason: why } : {}),
      ...(start.followUp ? { followUp: start.followUp } : {}),
    };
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
        <ChosenPatient
          name={patient.fullName}
          label={t("appointments:book.patient")}
          change={
            findPatient && {
              label: t("appointments:book.change"),
              onClick: () => setPatient(undefined),
            }
          }
        />
      ) : (
        findPatient?.({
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
