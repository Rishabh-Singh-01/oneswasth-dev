import { type Appointment, newId } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { useOffline } from "../../lib/realtime";
import { showToast } from "../../lib/toast";
import { useRun } from "../../lib/use-run";
import { useArrive, useKeep, useMarkNoShow, useRestore } from "./api";
import { isRestorable } from "./appointment-list";

const versionOf = (a: Appointment) => ({ id: a.id, body: { expectedVersion: a.version } });

/**
 * The one-click actions on an appointment. Each says what happened in a toast once it is saved,
 * with Undo where it can be taken back. `today` is the clinic's day.
 */
export function useAppointmentActions(today: string) {
  const { t } = useTranslation("appointments");
  const offline = useOffline();
  const run = useRun();
  const arrive = useArrive();
  const noShow = useMarkNoShow();
  const keep = useKeep();
  const restore = useRestore();

  const putBack = (a: Appointment) =>
    run(restore.mutateAsync(versionOf(a)), () =>
      showToast({ message: t("toast.undone", { name: a.patient.fullName }) }),
    );
  const say = (key: "arrived" | "noShow" | "cancelled" | "kept", saved: Appointment) =>
    showToast({
      message: t(`toast.${key}`, { name: saved.patient.fullName }),
      ...(isRestorable(saved, today)
        ? { action: { label: t("toast.undo"), run: () => putBack(saved) } }
        : {}),
    });

  return {
    /** Nothing can be saved now, so nothing is offered. */
    offline,
    /** A change is on its way: a second click must not send another. */
    busy: arrive.isPending || noShow.isPending || keep.isPending || restore.isPending,
    arrive: (a: Appointment) => {
      const { id, body } = versionOf(a);
      run(arrive.mutateAsync({ id, body: { ...body, visitId: newId() } }), (saved) =>
        say("arrived", saved),
      );
    },
    noShow: (a: Appointment) =>
      run(noShow.mutateAsync(versionOf(a)), (saved) => say("noShow", saved)),
    keep: (a: Appointment) => run(keep.mutateAsync(versionOf(a)), (saved) => say("kept", saved)),
    restore: putBack,
    /** After an arrival or a cancellation that a dialog has sent. */
    arrived: (saved: Appointment) => say("arrived", saved),
    cancelled: (saved: Appointment) => say("cancelled", saved),
  };
}
export type AppointmentActions = ReturnType<typeof useAppointmentActions>;
