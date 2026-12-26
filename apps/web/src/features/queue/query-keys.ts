import { dayKeys } from "../../lib/query-keys";

export const queueKeys = {
  all: dayKeys.queue,
  /** Reception's board of every doctor. */
  board: () => [...queueKeys.all, "board"] as const,
  /** The signed-in doctor's own queue. */
  mine: () => [...queueKeys.all, "mine"] as const,
  /** A patient's active follow-ups, asked about when they come in. */
  followUpsOf: (patientId: string) => [...dayKeys.followUps, "to-answer", patientId] as const,
  availability: () => [...queueKeys.all, "availability"] as const,
  /** Not a request: names the move mutation, whose optimistic order a refresh must not undo. */
  move: () => [...queueKeys.all, "move"] as const,
};
