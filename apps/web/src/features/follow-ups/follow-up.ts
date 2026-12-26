import type { FollowUp } from "@oneswasth/shared";

const OPEN = new Set(["registered", "waiting", "consulting"]);

/** The visit the patient is at the clinic for now, because of this follow-up. */
export const openVisitOf = ({ resultingVisit }: FollowUp) =>
  resultingVisit && OPEN.has(resultingVisit.status) ? resultingVisit : undefined;

/** The appointment booked from it that the patient has not arrived for yet. */
export const bookingOf = ({ appointment }: FollowUp) =>
  appointment?.status === "scheduled" ? appointment : undefined;

export const isDue = ({ dueState }: Pick<FollowUp, "dueState">): boolean =>
  dueState === "overdue" || dueState === "due_today";

/** The day a closed one was closed, else the day it is due. */
export const dayOf = (f: FollowUp): string => f.completedAt ?? f.cancelledAt ?? f.dueDate;
