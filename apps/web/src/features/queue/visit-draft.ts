import type { CreateVisitRequest, QueueBoard } from "@oneswasth/shared";
import { takesPatients } from "./board";

/** `queue`: into a doctor's queue; `arrived`: only note the arrival; `none`: no visit today. */
export type VisitMode = "queue" | "arrived" | "none";
export type VisitDraft = { mode: VisitMode; doctorId: string; reason: string };

/** How a visit left open on an earlier day ended. */
export type Ending = "completed" | "cancelled";

/** The choice when there is only one doctor to choose. */
export function onlyDoctorId(board: QueueBoard | undefined): string {
  const taking = board?.doctors.filter(takesPatients) ?? [];
  return taking.length === 1 ? (taking[0]?.doctorId ?? "") : "";
}

/** The request for a draft with a visit in it. */
export function toCreateVisit(
  draft: VisitDraft,
  ids: { id: string; patientId: string },
  links: Pick<CreateVisitRequest, "resolveEarlier" | "appointment" | "followUps"> = {},
): CreateVisitRequest {
  const reason = draft.reason.trim();
  return {
    ...ids,
    addToQueue: draft.mode === "queue",
    ...(draft.doctorId ? { doctorId: draft.doctorId } : {}),
    ...(reason ? { reason } : {}),
    ...links,
  };
}
