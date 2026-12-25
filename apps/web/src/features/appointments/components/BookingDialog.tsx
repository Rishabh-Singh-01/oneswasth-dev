import type { Appointment } from "@oneswasth/shared";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogBody, DialogContent, DialogHeader } from "../../../components/ui/dialog";
import { showToast } from "../../../lib/toast";
import { useAppointmentText } from "../use-appointment-text";
import type { BookableDoctor } from "../use-slot-choice";
import { BookingForm, type BookingPatient } from "./BookingForm";

/** What is filled in when the dialog opens. */
export type BookingStart = {
  patient?: BookingPatient | undefined;
  doctorId: string;
  date: string;
  reason?: string | undefined;
};

/** A new appointment: first the patient, then the doctor, day and time. */
export function BookingDialog({
  start,
  doctors,
  today,
  findPatient,
  onClose,
}: {
  start: BookingStart;
  doctors: readonly BookableDoctor[];
  /** Today at the clinic. */
  today: string;
  /** The patient search, which belongs to the patients feature. */
  findPatient: (onPick: (patient: BookingPatient) => void) => ReactNode;
  onClose: () => void;
}) {
  const { t } = useTranslation(["appointments", "common"]);
  const text = useAppointmentText();
  const [patient, setPatient] = useState(start.patient);
  const booked = (a: Appointment) => {
    showToast({
      message: t("appointments:toast.booked", {
        name: a.patient.fullName,
        when: text.timeOn(today, a.startsAt),
      }),
    });
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-w-xl">
        <DialogHeader
          icon="event_available"
          title={t("appointments:book.title")}
          description={t("appointments:book.help")}
          closeLabel={t("common:close")}
        />
        {patient ? (
          <BookingForm
            patient={patient}
            start={{ doctorId: start.doctorId, date: start.date, reason: start.reason ?? "" }}
            doctors={doctors}
            today={today}
            onChangePatient={() => setPatient(undefined)}
            onBooked={booked}
            onCancel={onClose}
          />
        ) : (
          <DialogBody className="pb-gutter-xl">{findPatient(setPatient)}</DialogBody>
        )}
      </DialogContent>
    </Dialog>
  );
}
