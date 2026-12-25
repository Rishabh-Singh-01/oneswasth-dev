import type { QueueVisit, VisitStatus } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { showToast } from "../../lib/toast";
import { useMe } from "../auth";
import { useCorrectVisit } from "./api";
import { useRun } from "./use-run";

/**
 * Undo for a toast, as `{ action }`. It is a correction, so the history keeps both changes. Only
 * reception may correct a visit: for a doctor there is no Undo.
 */
export function useUndo() {
  const { t } = useTranslation("queue");
  const canUndo = useMe().data?.roles.includes("receptionist") ?? false;
  const run = useRun();
  const correct = useCorrectVisit();
  const undo = (visit: QueueVisit, to: VisitStatus) => () => {
    const { id: visitId, version: expectedVersion, replacedVisitId } = visit;
    // Undoing a start also brings back the visit that it completed.
    const reopen = to === "waiting" && visit.status === "consulting" ? replacedVisitId : undefined;
    const body = { expectedVersion, to, ...(reopen ? { reopenVisitId: reopen } : {}) };
    run(correct.mutateAsync({ visitId, body }), () =>
      showToast({ message: t("toast.undone", { name: visit.patient.fullName }) }),
    );
  };
  return {
    isPending: correct.isPending,
    actionFor: (visit: QueueVisit, to: VisitStatus | undefined) =>
      canUndo && to ? { action: { label: t("toast.undo"), run: undo(visit, to) } } : {},
  };
}
