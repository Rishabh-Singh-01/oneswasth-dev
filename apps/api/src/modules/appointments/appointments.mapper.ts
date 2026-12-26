import { type Appointment, ageOn } from "@oneswasth/shared";
import type { AppointmentView, LinkedVisit } from "./appointments.repo";

const patientOf = (a: AppointmentView, today: string): Appointment["patient"] => {
  const age = ageOn(a, today);
  return {
    id: a.patientId,
    patientNumber: a.patientNumber,
    fullName: a.patientName,
    ...(age === null ? {} : { ageYears: age }),
    ...(a.gender ? { gender: a.gender } : {}),
    ...(a.mobileE164 ? { mobileE164: a.mobileE164 } : {}),
  };
};

/** `visit`: only of a patient who has arrived; an undone arrival's cancelled visit is history. */
export function toAppointment(
  a: AppointmentView,
  visit: LinkedVisit | undefined,
  today: string,
): Appointment {
  const hasArrived = a.status === "arrived" || a.status === "completed";
  return {
    id: a.id,
    status: a.status,
    startsAt: a.startsAt.toISOString(),
    slotMinutes: a.slotMinutes,
    clinicDate: a.clinicDate,
    patient: patientOf(a, today),
    doctorId: a.doctorId,
    doctorName: a.doctorName,
    ...(a.reason ? { reason: a.reason } : {}),
    ...(a.arrivedAt ? { arrivedAt: a.arrivedAt.toISOString() } : {}),
    ...(a.cancelledFrom ? { cancelledFrom: a.cancelledFrom } : {}),
    ...(a.attentionReason ? { attentionReason: a.attentionReason } : {}),
    ...(visit && hasArrived
      ? { visit: { id: visit.id, status: visit.status, version: visit.version } }
      : {}),
    version: a.version,
  };
}
