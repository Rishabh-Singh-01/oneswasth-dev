import type { DoctorQueue, QueueVisit } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { showToast } from "../../lib/toast";
import { useRun } from "../../lib/use-run";
import { useMoveVisit } from "./api";
import { takesPatients } from "./board";
import type { Undo } from "./use-undo";

/** The part of `useQueueActions` that changes where someone waits, not their status. */
export function useOrderActions(undo: Undo) {
  const { t } = useTranslation("queue");
  const run = useRun();
  const move = useMoveVisit();
  return {
    /** After a reassignment that a dialog has sent. `from` is the doctor they waited for. */
    reassigned: (visit: QueueVisit, from: DoctorQueue | undefined) =>
      showToast({
        message: t("toast.reassigned", {
          name: visit.patient.fullName,
          doctor: visit.doctorName ?? "",
        }),
        ...(from && takesPatients(from) ? undo.ofReassign(visit, from) : {}),
      }),

    move: (waiting: readonly QueueVisit[], index: number, direction: "up" | "down") => {
      const visit = waiting[index];
      const target = index + (direction === "up" ? -1 : 1);
      const neighbour = waiting[target];
      if (visit && neighbour) {
        run(
          move.mutateAsync({
            visitId: visit.id,
            body: { expectedVersion: visit.version, direction, swapWithVisitId: neighbour.id },
          }),
          (moved) =>
            showToast({
              message: t("toast.moved", { name: moved.patient.fullName, rank: target + 1 }),
              ...undo.ofMove(moved, neighbour.id, direction),
            }),
        );
      }
    },
  };
}
