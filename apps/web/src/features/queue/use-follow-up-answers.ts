import type { FollowUp } from "@oneswasth/shared";
import { useState } from "react";

const HERE = new Set(["registered", "waiting", "consulting"]);

/**
 * Those to ask about when a patient comes in. Not the ones booked as the appointment they came for,
 * which come along by themselves, nor the ones they are here for already.
 */
const toAsk = (followUps: readonly FollowUp[], appointmentId: string | undefined): FollowUp[] =>
  followUps.filter(
    (f) =>
      !(appointmentId && f.appointment?.id === appointmentId) &&
      !(f.resultingVisit && HERE.has(f.resultingVisit.status)),
  );

/**
 * Which follow-ups a visit is for. One that is due or overdue is ticked at the start, being the
 * likely reason; one that is due later only if someone says so.
 */
export function useFollowUpAnswers(
  followUps: readonly FollowUp[],
  appointmentId: string | undefined,
) {
  // Only what someone ticked or unticked, by id.
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const asked = toAsk(followUps, appointmentId);
  const isChosen = (f: FollowUp): boolean => answers[f.id] ?? f.dueState !== "upcoming";
  const chosen = asked.filter(isChosen).map((f) => ({ id: f.id, expectedVersion: f.version }));
  return {
    question: {
      followUps: asked,
      isChosen,
      onChange: (f: FollowUp, isTicked: boolean) => setAnswers((a) => ({ ...a, [f.id]: isTicked })),
    },
    /** For the request. */
    answer: chosen.length > 0 ? { followUps: chosen } : {},
  };
}
