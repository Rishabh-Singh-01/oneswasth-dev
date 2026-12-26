/**
 * The calendar module (no routes): which times of a doctor can be booked, and keeping appointments
 * in step with what happens around them. The clinic, staff and queue modules use it, so it uses
 * none of them; callers pass `today`. Booking itself is in the appointments module.
 */
export { lockForArrival } from "./calendar.arrival";
export { hasStarted, listFreeSlots, reclaimSlot, takeSlot } from "./calendar.day";
export { countComing, listExpected, nextExpected } from "./calendar.expected";
export { refreshFlags } from "./calendar.flags";
export {
  lockAppointment,
  lockClinicForQueue,
  lockDoctorCalendar,
  lockForBooking,
} from "./calendar.locks";
export {
  type AppointmentRow,
  applyAppointmentStatus,
  changeAppointment,
  followVisits,
  recordAppointmentEvent,
} from "./calendar.status";
