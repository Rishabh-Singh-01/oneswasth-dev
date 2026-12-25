import type { DoctorQueue, QueueVisit } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { useLiveStatus } from "../../lib/realtime";
import { showToast } from "../../lib/toast";
import { useEndVisit, useMoveVisit, useStartConsulting } from "./api";
import { useRun } from "./use-run";
import { useUndo } from "./use-undo";

/**
 * The one-click actions of the queue screens. Each says what happened in a toast, only after the
 * API has saved it. Reception can undo the ones that are easy to get wrong.
 */
export function useQueueActions() {
  const { t } = useTranslation("queue");
  const offline = useLiveStatus() === "offline";
  const run = useRun();
  const start = useStartConsulting();
  const end = useEndVisit();
  const move = useMoveVisit();
  const undo = useUndo();

  return {
    /** Nothing can be saved now, so nothing is offered. */
    offline,
    /** A status change is on its way: a second click must not send another. */
    busy: start.isPending || end.isPending || undo.isPending,

    start: (visit: QueueVisit, doctor: DoctorQueue) => {
      const current = doctor.consulting;
      const name = visit.patient.fullName;
      run(
        start.mutateAsync({
          visitId: visit.id,
          body: {
            expectedVersion: visit.version,
            expectedConsultingVisitId: current?.id ?? null,
          },
        }),
        (started) =>
          showToast({
            message: current
              ? t("toast.startedAndCompleted", { name, previous: current.patient.fullName })
              : t("toast.started", { name }),
            ...undo.actionFor(started, "waiting"),
          }),
      );
    },

    end: (visit: QueueVisit, to: "completed" | "cancelled") =>
      run(end.mutateAsync({ visit, to }), () =>
        showToast({ message: t(`toast.${to}`, { name: visit.patient.fullName }) }),
      ),

    /** After a cancellation that a dialog has sent. */
    cancelled: (visit: QueueVisit) =>
      showToast({
        message: t("toast.cancelled", { name: visit.patient.fullName }),
        ...undo.actionFor(visit, visit.cancelledFrom),
      }),

    move: (waiting: readonly QueueVisit[], index: number, direction: "up" | "down") => {
      const visit = waiting[index];
      const neighbour = waiting[index + (direction === "up" ? -1 : 1)];
      if (visit && neighbour) {
        run(
          move.mutateAsync({
            visitId: visit.id,
            body: { expectedVersion: visit.version, direction, swapWithVisitId: neighbour.id },
          }),
        );
      }
    },
  };
}
export type QueueActions = ReturnType<typeof useQueueActions>;
