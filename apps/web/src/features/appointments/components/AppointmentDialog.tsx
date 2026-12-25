import type { Appointment } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogHeader } from "../../../components/ui/dialog";
import { showToast } from "../../../lib/toast";
import type { AppointmentActions } from "../use-appointment-actions";
import { useAppointmentText } from "../use-appointment-text";
import type { BookableDoctor } from "../use-slot-choice";
import { CancelAppointmentForm } from "./CancelAppointmentForm";
import { RescheduleForm } from "./RescheduleForm";

const HEADER = {
  reschedule: { icon: "event_repeat", tone: "info" },
  cancel: { icon: "event_busy", tone: "error" },
} as const;

/** Reschedule or cancel the appointment picked in the list. */
export function AppointmentDialog({
  kind,
  appointment,
  doctors,
  today,
  actions,
  onClose,
}: {
  kind: keyof typeof HEADER;
  /** As it is now, so the next try after a refusal sends the current version. */
  appointment: Appointment;
  doctors: readonly BookableDoctor[];
  today: string;
  actions: AppointmentActions;
  onClose: () => void;
}) {
  const { t } = useTranslation(["appointments", "common"]);
  const text = useAppointmentText();
  const { fullName: name } = appointment.patient;
  const isArrived = appointment.status === "arrived" && appointment.visit?.status === "registered";
  const help = { when: text.when(appointment), doctor: appointment.doctorName };
  const cancelHelp = isArrived ? "appointments:cancel.helpArrived" : "appointments:cancel.help";
  const saved = (a: Appointment) => {
    const moved = a.startsAt !== appointment.startsAt || a.doctorId !== appointment.doctorId;
    showToast({
      message: moved
        ? t("appointments:toast.rescheduled", { name, when: text.when(a) })
        : t("appointments:toast.saved", { name }),
    });
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className={kind === "reschedule" ? "max-w-160" : undefined}>
        <DialogHeader
          {...HEADER[kind]}
          title={t(`appointments:${kind}.title`, { name })}
          description={t(kind === "cancel" ? cancelHelp : "appointments:reschedule.help", help)}
          closeLabel={t("common:close")}
        />
        {kind === "reschedule" ? (
          <RescheduleForm
            appointment={appointment}
            doctors={doctors}
            today={today}
            onSaved={saved}
            onCancel={onClose}
          />
        ) : (
          <CancelAppointmentForm
            appointment={appointment}
            onCancelled={(a) => {
              actions.cancelled(a);
              onClose();
            }}
            onCancel={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
