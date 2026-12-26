import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { refreshAppointments } from "../../features/appointments";
import { refreshQueues } from "../../features/queue";
import { refreshVisits } from "../../features/visits";
import { startLiveUpdates } from "../../lib/realtime";

/** Keeps the queues, visits and appointments of every signed-in screen up to date, for as long as the frame is shown. */
export function LiveUpdates({ clinicId }: { clinicId: string }) {
  const qc = useQueryClient();
  useEffect(
    () =>
      startLiveUpdates(clinicId, () => {
        void refreshQueues(qc);
        void refreshVisits(qc);
        void refreshAppointments(qc);
      }),
    [clinicId, qc],
  );
  return null;
}
