import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { refreshAppointments } from "../../features/appointments";
import { refreshDocuments } from "../../features/documents";
import { refreshFollowUps } from "../../features/follow-ups";
import { outdatePatientLists } from "../../features/patients";
import { refreshQueues } from "../../features/queue";
import { refreshVisits } from "../../features/visits";
import { startLiveUpdates } from "../../lib/realtime";

/**
 * Keeps the queues, visits, appointments, follow-ups and documents of every signed-in screen up to
 * date, for as long as the frame is shown.
 */
export function LiveUpdates({ clinicId }: { clinicId: string }) {
  const qc = useQueryClient();
  useEffect(
    () =>
      startLiveUpdates(clinicId, () => {
        void refreshQueues(qc);
        void refreshVisits(qc);
        void refreshAppointments(qc);
        void refreshFollowUps(qc);
        void refreshDocuments(qc);
        void outdatePatientLists(qc);
      }),
    [clinicId, qc],
  );
  return null;
}
