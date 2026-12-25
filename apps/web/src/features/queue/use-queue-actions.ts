import type { DoctorQueue, QueueVisit } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { useLiveStatus } from "../../lib/realtime";
import { showToast } from "../../lib/toast";
import { useEndVisit, useStartConsulting } from "./api";
import { useOrderActions } from "./use-order-actions";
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
  const undo = useUndo();
  const order = useOrderActions(undo);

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
            ...undo.ofStatus(started, "waiting"),
          }),
      );
    },

    complete: (visit: QueueVisit) =>
      run(end.mutateAsync({ visit, to: "completed" }), (completed) =>
        showToast({
          message: t("toast.completed", { name: visit.patient.fullName }),
          ...undo.ofStatus(completed, "consulting"),
        }),
      ),

    /** A visit of an earlier day. It cannot be opened again, so there is no Undo. */
    endEarlier: (visit: QueueVisit, to: "completed" | "cancelled") =>
      run(end.mutateAsync({ visit, to }), () =>
        showToast({ message: t(`toast.${to}`, { name: visit.patient.fullName }) }),
      ),

    /** After a cancellation that a dialog has sent. */
    cancelled: (visit: QueueVisit) =>
      showToast({
        message: t("toast.cancelled", { name: visit.patient.fullName }),
        ...undo.ofStatus(visit, visit.cancelledFrom),
      }),

    ...order,
  };
}
export type QueueActions = ReturnType<typeof useQueueActions>;
