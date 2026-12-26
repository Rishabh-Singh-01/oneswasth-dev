import { z } from "zod";
import type { ClinicDate } from "./schedule";

export const FollowUpStatus = z.enum(["active", "completed", "cancelled"]);
export type FollowUpStatus = z.infer<typeof FollowUpStatus>;

/** Where an active follow-up stands. Worked out from its due date, never stored. */
export const FollowUpDueState = z.enum(["overdue", "due_today", "upcoming"]);
export type FollowUpDueState = z.infer<typeof FollowUpDueState>;

/** What came of a phone call about a follow-up. It changes no status. */
export const CallOutcome = z.enum(["reached", "no_answer", "wrong_number"]);
export type CallOutcome = z.infer<typeof CallOutcome>;

/** How far ahead a follow-up can be due, counted from today at the clinic. */
export const FOLLOW_UP_HORIZON_DAYS = 730;

/** How many follow-ups one visit can answer. */
export const FOLLOW_UPS_PER_VISIT_MAX = 20;

const TRANSITIONS: Record<FollowUpStatus, readonly FollowUpStatus[]> = {
  active: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

/** DOM-STATE-1: the normal course. Going back to `active` is a correction (`canReopenFollowUp`). */
export const canTransitionFollowUp = (from: FollowUpStatus, to: FollowUpStatus): boolean =>
  TRANSITIONS[from].includes(to);

/**
 * Whether a person may make it active again. One that its visit completed goes back by correcting
 * the visit, so that the two never disagree.
 */
export const canReopenFollowUp = (followUp: {
  status: FollowUpStatus;
  completedByVisit: boolean;
}): boolean =>
  followUp.status === "cancelled" ||
  (followUp.status === "completed" && !followUp.completedByVisit);

/** `today` is the clinic's. */
export function dueStateOf(dueDate: ClinicDate, today: ClinicDate): FollowUpDueState {
  if (dueDate < today) {
    return "overdue";
  }
  return dueDate === today ? "due_today" : "upcoming";
}
