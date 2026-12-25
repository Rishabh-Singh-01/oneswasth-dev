import { z } from "zod";

export const VisitStatus = z.enum([
  "registered",
  "waiting",
  "consulting",
  "completed",
  "cancelled",
]);
export type VisitStatus = z.infer<typeof VisitStatus>;

/** Not finished yet. A patient has at most one of these a day. */
export const OPEN_VISIT_STATUSES: readonly VisitStatus[] = ["registered", "waiting", "consulting"];

export const VisitType = z.enum(["walk_in", "appointment"]);
export type VisitType = z.infer<typeof VisitType>;

/** `1042` → `VIS-1042`: the visit id people see and say (DOM-ID-1). */
export const formatVisitNumber = (n: number): string => `VIS-${n}`;

/** The normal course of a visit. Anything else is a correction (see `correctionsOf`). */
const TRANSITIONS: Record<VisitStatus, readonly VisitStatus[]> = {
  registered: ["waiting", "cancelled"],
  waiting: ["consulting", "cancelled"],
  consulting: ["completed"],
  completed: [],
  cancelled: [],
};

/** DOM-STATE-1: used by the API to validate and by the UI to enable buttons. */
export const canTransitionVisit = (from: VisitStatus, to: VisitStatus): boolean =>
  TRANSITIONS[from].includes(to);

/** The doctor writes during the consultation or any time after it. */
export const acceptsNotes = (status: VisitStatus): boolean =>
  status === "consulting" || status === "completed";

/** What `correctionsOf` needs to know about a visit. */
type CorrectableVisit = {
  status: VisitStatus;
  /** The status a cancelled visit had before. */
  cancelledFrom?: VisitStatus | null | undefined;
  /** The visit belongs to a clinic day before today. */
  isEarlierDay: boolean;
};

/**
 * The statuses reception may correct a visit to. The original change always stays in the history.
 * A visit of an earlier day can only end: it never goes back into a queue.
 */
export function correctionsOf(visit: CorrectableVisit): readonly VisitStatus[] {
  const { status, cancelledFrom, isEarlierDay } = visit;
  switch (status) {
    case "registered":
      return [];
    case "waiting":
      // Seen by the doctor, but nobody marked it at the time.
      return isEarlierDay ? ["completed"] : [];
    case "consulting":
      return isEarlierDay ? ["cancelled"] : ["waiting", "cancelled"];
    case "completed":
      return isEarlierDay ? ["cancelled"] : ["consulting", "cancelled"];
    case "cancelled":
      return isEarlierDay || !cancelledFrom ? [] : [cancelledFrom];
    default:
      return status satisfies never;
  }
}
