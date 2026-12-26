import {
  type AddToQueueRequest,
  type Availability,
  type CancelVisitRequest,
  type CorrectVisitRequest,
  type CreateVisitRequest,
  canTransitionVisit,
  FOLLOW_UPS_PER_VISIT_MAX,
  type MoveVisitRequest,
  type QueueBoard,
  type QueueVisit,
  type ReassignVisitRequest,
  type StartConsultingRequest,
} from "@oneswasth/shared";
import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "../../lib/api/client";
import { dayKeys } from "../../lib/query-keys";
import { withMove } from "./board";
import { queueKeys } from "./query-keys";

type Enabled = { enabled?: boolean };

export function useBoard(options: Enabled = {}) {
  return useQuery({
    queryKey: queueKeys.board(),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/queues/today", { signal })),
    ...options,
  });
}

export function useMyQueue(options: Enabled = {}) {
  return useQuery({
    queryKey: queueKeys.mine(),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/queues/mine", { signal })),
    ...options,
  });
}

export function useAvailability(options: Enabled = {}) {
  return useQuery({
    queryKey: queueKeys.availability(),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/doctor-availability", { signal })),
    ...options,
  });
}

/**
 * What a patient could have come back for. Only a help: without an answer they can be added all the
 * same, so it is not asked for twice.
 */
export function useActiveFollowUps(patientId: string) {
  return useQuery({
    queryKey: queueKeys.followUpsOf(patientId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET("/v1/patients/{patientId}/follow-ups", {
          params: {
            path: { patientId },
            query: { status: "active", limit: FOLLOW_UPS_PER_VISIT_MAX },
          },
          signal,
        }),
      ),
    retry: false,
  });
}

/**
 * Reads the queues again, except while a move is on its way: its order is already on screen, and
 * the move itself reads the queues when it is done.
 */
export function refreshQueues(qc: QueryClient): Promise<void> {
  return qc.isMutating({ mutationKey: queueKeys.move() }) > 0
    ? Promise.resolve()
    : qc.invalidateQueries({ queryKey: queueKeys.all });
}

/**
 * A command on the queue. The screen changes only once the API has said yes, and is read again
 * also after a refusal, which mostly means that a colleague was first. Appointments and follow-ups
 * follow their visit, so they are read again too.
 */
function useCommand<V, R>(mutationFn: (variables: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () =>
      Promise.all([
        refreshQueues(qc),
        qc.invalidateQueries({ queryKey: dayKeys.appointments }),
        qc.invalidateQueries({ queryKey: dayKeys.followUps }),
      ]),
  });
}

const at = (visitId: string) => ({ params: { path: { visitId } } });
type On<B> = { visitId: string; body: B };

/** The caller supplies the client-generated id, once per dialog open, so a retry is idempotent. */
export const useCreateVisit = () =>
  useCommand((body: CreateVisitRequest) => unwrap(api.POST("/v1/visits", { body })));

export const useAddToQueue = () =>
  useCommand(({ visitId, body }: On<AddToQueueRequest>) =>
    unwrap(api.POST("/v1/visits/{visitId}/add-to-queue", { ...at(visitId), body })),
  );

export const useReassign = () =>
  useCommand(({ visitId, body }: On<ReassignVisitRequest>) =>
    unwrap(api.POST("/v1/visits/{visitId}/reassign", { ...at(visitId), body })),
  );

export const useStartConsulting = () =>
  useCommand(({ visitId, body }: On<StartConsultingRequest>) =>
    unwrap(api.POST("/v1/visits/{visitId}/start-consulting", { ...at(visitId), body })),
  );

const correct = ({ visitId, body }: On<CorrectVisitRequest>) =>
  unwrap(api.POST("/v1/visits/{visitId}/correct", { ...at(visitId), body }));

const cancel = ({ visitId, body }: On<CancelVisitRequest>) =>
  unwrap(api.POST("/v1/visits/{visitId}/cancel", { ...at(visitId), body }));

export const useCancelVisit = () => useCommand(cancel);
export const useCorrectVisit = () => useCommand(correct);

/**
 * Ends a visit: the normal step where there is one, else a correction (a patient of an earlier day
 * who was seen while still marked as waiting).
 */
export const useEndVisit = () =>
  useCommand(({ visit, to }: { visit: QueueVisit; to: "completed" | "cancelled" }) => {
    const visitId = visit.id;
    const expectedVersion = visit.version;
    if (!canTransitionVisit(visit.status, to)) {
      return correct({ visitId, body: { expectedVersion, to } });
    }
    return to === "cancelled"
      ? cancel({ visitId, body: { expectedVersion } })
      : unwrap(
          api.POST("/v1/visits/{visitId}/complete", { ...at(visitId), body: { expectedVersion } }),
        );
  });

/**
 * Moves a waiting visit one place. The only optimistic change: the order is on screen at once and
 * goes back if the API refuses. Moves are sent one after another, in the order they were made.
 */
export function useMoveVisit() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: queueKeys.move(),
    scope: { id: "queue-move" },
    mutationFn: ({ visitId, body }: On<MoveVisitRequest>) =>
      unwrap(api.POST("/v1/visits/{visitId}/move", { ...at(visitId), body })),
    onMutate: async ({ visitId, body }) => {
      await qc.cancelQueries({ queryKey: queueKeys.board() });
      const before = qc.getQueryData<QueueBoard>(queueKeys.board());
      if (before) {
        qc.setQueryData(queueKeys.board(), withMove(before, visitId, body.swapWithVisitId));
      }
      return { before };
    },
    onError: (_error, _variables, context) => {
      if (context?.before) {
        qc.setQueryData(queueKeys.board(), context.before);
      }
    },
    // This one still counts: read the queues only after the last of several moves.
    onSettled: () => {
      if (qc.isMutating({ mutationKey: queueKeys.move() }) === 1) {
        void qc.invalidateQueries({ queryKey: queueKeys.all });
      }
    },
  });
}

export const useSetAvailability = () =>
  useCommand(
    ({
      doctorId,
      ...body
    }: {
      doctorId: string;
      status: Availability;
      expectedStatus: Availability;
    }) =>
      unwrap(
        api.POST("/v1/doctors/{doctorId}/availability", { params: { path: { doctorId } }, body }),
      ),
  );

export const useCloseDay = () =>
  useCommand((id: string) => unwrap(api.POST("/v1/clinic-day/close", { body: { id } })));

export const useReopenDay = () =>
  useCommand((closureId: string) =>
    unwrap(api.POST("/v1/clinic-day/reopen", { body: { closureId } })),
  );
