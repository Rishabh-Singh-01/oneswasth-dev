import type { QueueVisit, VisitStatus } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { showToast } from "../../lib/toast";
import { useMe } from "../auth";
import { useCorrectVisit, useMoveVisit, useReassign } from "./api";
import { useRun } from "./use-run";

type Origin = { doctorId: string; fullName: string };

/**
 * Undo for a toast, as `{ action }`. Each one is a new command, so the history keeps both changes.
 * Only reception may correct, move or reassign a visit: for a doctor there is no Undo.
 */
export function useUndo() {
  const { t } = useTranslation("queue");
  const canUndo = useMe().data?.roles.includes("receptionist") ?? false;
  const run = useRun();
  const correct = useCorrectVisit();
  const move = useMoveVisit();
  const reassign = useReassign();
  const offer = (undo: () => void) =>
    canUndo ? { action: { label: t("toast.undo"), run: undo } } : {};
  const undone = (visit: QueueVisit) => () =>
    showToast({ message: t("toast.undone", { name: visit.patient.fullName }) });

  return {
    isPending: correct.isPending || reassign.isPending,

    /** Back to the status before. */
    ofStatus: (visit: QueueVisit, to: VisitStatus | undefined) => {
      if (!to) {
        return {};
      }
      const { id: visitId, version: expectedVersion, replacedVisitId } = visit;
      // Undoing a start also brings back the visit that it completed.
      const reopen =
        to === "waiting" && visit.status === "consulting" ? replacedVisitId : undefined;
      const body = { expectedVersion, to, ...(reopen ? { reopenVisitId: reopen } : {}) };
      return offer(() => run(correct.mutateAsync({ visitId, body }), undone(visit)));
    },

    /** The same two change places again; refused if the order has changed since. */
    ofMove: (visit: QueueVisit, neighbourId: string, direction: "up" | "down") =>
      offer(() =>
        run(
          move.mutateAsync({
            visitId: visit.id,
            body: {
              expectedVersion: visit.version,
              direction: direction === "up" ? "down" : "up",
              swapWithVisitId: neighbourId,
            },
          }),
          undone(visit),
        ),
      ),

    /** Back to the first doctor. Their old place is gone, so the message says where they are now. */
    ofReassign: (visit: QueueVisit, from: Origin) =>
      offer(() =>
        run(
          reassign.mutateAsync({
            visitId: visit.id,
            body: { expectedVersion: visit.version, doctorId: from.doctorId },
          }),
          () =>
            showToast({
              message: t("toast.reassignUndone", {
                name: visit.patient.fullName,
                doctor: from.fullName,
              }),
            }),
        ),
      ),
  };
}
export type Undo = ReturnType<typeof useUndo>;
