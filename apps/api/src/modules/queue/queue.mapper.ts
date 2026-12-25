import {
  ageOn,
  type ClinicDayClosure,
  type DoctorAvailability,
  type DoctorQueue,
  type ExpectedAppointment,
  type QueueVisit,
} from "@oneswasth/shared";
import type { DoctorRow } from "./queue.doctors.repo";
import type { VisitView } from "./queue.repo";

const instant = <K extends string>(key: K, at: Date | null) =>
  (at ? { [key]: at.toISOString() } : {}) as { [P in K]?: string };

export function toQueueVisit(v: VisitView, today: string): QueueVisit {
  const age = ageOn(v, today);
  return {
    id: v.id,
    visitNumber: v.visitNumber,
    type: v.visitType,
    ...instant("appointmentAt", v.appointmentAt),
    status: v.status,
    clinicDate: v.clinicDate,
    patient: {
      id: v.patientId,
      patientNumber: v.patientNumber,
      fullName: v.patientName,
      ...(age === null ? {} : { ageYears: age }),
      ...(v.gender ? { gender: v.gender } : {}),
    },
    ...(v.doctorId ? { doctorId: v.doctorId } : {}),
    ...(v.doctorName ? { doctorName: v.doctorName } : {}),
    ...(v.reason ? { reason: v.reason } : {}),
    registeredAt: v.registeredAt.toISOString(),
    ...instant("waitingAt", v.waitingAt),
    ...instant("consultingAt", v.consultingAt),
    ...instant("completedAt", v.completedAt),
    ...instant("cancelledAt", v.cancelledAt),
    ...(v.cancelledFrom ? { cancelledFrom: v.cancelledFrom } : {}),
    ...(v.replacedVisitId ? { replacedVisitId: v.replacedVisitId } : {}),
    version: v.version,
  };
}

/** Nobody has to set a status in the morning: a doctor without one today is available. */
export const toAvailability = (d: DoctorRow): DoctorAvailability => ({
  doctorId: d.id,
  status: d.availability ?? "available",
  ...instant("updatedAt", d.availabilityAt),
});

type ExpectedRow = Omit<ExpectedAppointment, "startsAt"> & { startsAt: Date };

export const toExpected = (a: ExpectedRow): ExpectedAppointment => ({
  ...a,
  startsAt: a.startsAt.toISOString(),
});

/** A doctor's queue from today's visits (any doctor's; already in queue order). */
export function toDoctorQueue(
  d: DoctorRow,
  visits: readonly VisitView[],
  today: string,
): DoctorQueue {
  const own = visits.filter((v) => v.doctorId === d.id);
  const consulting = own.find((v) => v.status === "consulting");
  return {
    doctorId: d.id,
    fullName: d.fullName,
    ...(d.specialization ? { specialization: d.specialization } : {}),
    ...(d.room ? { room: d.room } : {}),
    isActive: d.isActive,
    availability: toAvailability(d),
    ...(consulting ? { consulting: toQueueVisit(consulting, today) } : {}),
    waiting: own.filter((v) => v.status === "waiting").map((v) => toQueueVisit(v, today)),
    completedCount: own.filter((v) => v.status === "completed").length,
  };
}

type ClosureRow = {
  id: string;
  clinicDate: string;
  closedAt: Date;
  closedBy: string;
  reopenedAt?: Date;
};

export const toClosure = (c: ClosureRow): ClinicDayClosure => ({
  id: c.id,
  clinicDate: c.clinicDate,
  closedAt: c.closedAt.toISOString(),
  closedBy: c.closedBy,
  ...instant("reopenedAt", c.reopenedAt ?? null),
});
