import type { Appointment, FollowUpRef } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogHeader } from "../../../components/ui/dialog";
import { showToast } from "../../../lib/toast";
import { useAppointmentText } from "../use-appointment-text";
import type { BookableDoctor } from "../use-slot-choice";
import { BookingForm, type BookingPatient, type FindPatient } from "./BookingForm";

/** What is filled in when the dialog opens. */
export type BookingStart = {
  patient?: BookingPatient | undefined;
  doctorId: string;
  date: string;
  reason?: string | undefined;
  /** The follow-up it is booked from; the patient is then fixed. */
  followUp?: FollowUpRef | undefined;
};

/** A new appointment: the patient, doctor, day and time in one form. */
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
  /** Left out when the patient is fixed. */
  findPatient?: FindPatient;
  onClose: () => void;
}) {
  const { t } = useTranslation(["appointments", "common"]);
  const text = useAppointmentText();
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
      <DialogContent className="max-w-160">
        <DialogHeader
          icon="event_available"
          title={t("appointments:book.title")}
          description={t("appointments:book.help")}
          closeLabel={t("common:close")}
        />
        <BookingForm
          start={{ ...start, reason: start.reason ?? "" }}
          doctors={doctors}
          today={today}
          findPatient={findPatient}
          onBooked={booked}
          onCancel={onClose}
        />
      </DialogContent>
    </Dialog>
  );
}
