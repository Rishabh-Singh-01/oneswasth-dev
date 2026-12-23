import { z } from "zod";

/** A doctor's suggested correction: `applied` means reception updated the record by hand. */
export const CorrectionStatus = z.enum(["open", "applied", "dismissed"]);
export type CorrectionStatus = z.infer<typeof CorrectionStatus>;

const TRANSITIONS: Record<CorrectionStatus, readonly CorrectionStatus[]> = {
  open: ["applied", "dismissed"],
  applied: [],
  dismissed: [],
};

/** DOM-STATE-1: a resolved suggestion stays resolved. */
export const canTransitionCorrection = (from: CorrectionStatus, to: CorrectionStatus): boolean =>
  TRANSITIONS[from].includes(to);
