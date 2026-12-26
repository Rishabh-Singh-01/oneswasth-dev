/**
 * The follow-up links module (no routes): the status of a follow-up, and keeping it in step with
 * the visit and appointment it led to. The queue, appointments, patients, visits and staff modules
 * use it, so it uses none of them; callers pass `today`. The rest is in the follow-ups module.
 */
export {
  countActiveFollowUps,
  nextFollowUpsFrom,
  nextFollowUpsOf,
} from "./follow-up-links.next";
export {
  applyFollowUpStatus,
  changeFollowUp,
  type FollowUpRow,
  recordFollowUpEvent,
} from "./follow-up-links.status";
export {
  followUpsFollowVisits,
  linkFollowUpsToVisit,
  linkFollowUpToAppointment,
} from "./follow-up-links.visits";
