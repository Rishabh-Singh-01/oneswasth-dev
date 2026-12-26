import { type CallOutcome, canReopenFollowUp, type FollowUp, newId } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { useOffline } from "../../lib/realtime";
import { showToast } from "../../lib/toast";
import { useRun } from "../../lib/use-run";
import { useCompleteFollowUp, useLogCall, useReopenFollowUp, useUpdateFollowUp } from "./api";

const versionOf = (f: FollowUp) => ({ id: f.id, body: { expectedVersion: f.version } });

/** The one-click actions. Each says what happened once it is saved, with Undo where there is one. */
export function useFollowUpActions() {
  const { t } = useTranslation("followUps");
  const offline = useOffline();
  const run = useRun();
  const complete = useCompleteFollowUp();
  const reopen = useReopenFollowUp();
  const update = useUpdateFollowUp();
  const call = useLogCall();

  const putBack = (f: FollowUp) =>
    run(reopen.mutateAsync(versionOf(f)), (saved) =>
      showToast({ message: t("toast.reopened", { name: saved.patient.fullName }) }),
    );
  const closed = (key: "completed" | "cancelled", saved: FollowUp) =>
    showToast({
      message: t(`toast.${key}`, { name: saved.patient.fullName }),
      ...(canReopenFollowUp(saved)
        ? { action: { label: t("toast.undo"), run: () => putBack(saved) } }
        : {}),
    });

  return {
    /** Nothing can be saved now, so nothing is offered. */
    offline,
    /** A change is on its way: a second click must not send another. */
    busy: complete.isPending || reopen.isPending || update.isPending || call.isPending,
    complete: (f: FollowUp) =>
      run(complete.mutateAsync(versionOf(f)), (saved) => closed("completed", saved)),
    reopen: putBack,
    assignTo: (f: FollowUp, doctorId: string) =>
      run(
        update.mutateAsync({
          id: f.id,
          body: { expectedVersion: f.version, assignedDoctorId: doctorId },
        }),
        (saved) => showToast({ message: t("toast.assigned", { name: saved.patient.fullName }) }),
      ),
    logCall: (f: FollowUp, outcome: CallOutcome) =>
      run(call.mutateAsync({ id: f.id, body: { id: newId(), outcome } }), () =>
        showToast({
          message: t("toast.called", {
            name: f.patient.fullName,
            outcome: t(`call.${outcome}`),
          }),
        }),
      ),
    /** After a cancellation that a dialog has sent. */
    cancelled: (saved: FollowUp) => closed("cancelled", saved),
  };
}
export type FollowUpActions = ReturnType<typeof useFollowUpActions>;
