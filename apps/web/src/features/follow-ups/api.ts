import type {
  CancelFollowUpRequest,
  CreateFollowUpRequest,
  FollowUpView,
  LogCallRequest,
  UpdateFollowUpRequest,
} from "@oneswasth/shared";
import {
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api, unwrap } from "../../lib/api/client";
import { dayKeys } from "../../lib/query-keys";
import { followUpKeys, type PatientFollowUpFilter } from "./query-keys";

const PAGE = 25;
const pageQuery = (cursor: string) => ({ limit: PAGE, ...(cursor ? { cursor } : {}) });

export const refreshFollowUps = (qc: QueryClient): Promise<void> =>
  qc.invalidateQueries({ queryKey: followUpKeys.all });

/** The clinic's follow-ups of one tab. `doctorId`: empty for everyone, or `unassigned`. */
export function useFollowUps(view: FollowUpView, doctorId: string) {
  return useInfiniteQuery({
    queryKey: followUpKeys.list(view, doctorId),
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        api.GET("/v1/follow-ups", {
          params: { query: { view, ...pageQuery(pageParam), ...(doctorId ? { doctorId } : {}) } },
          signal,
        }),
      ),
    initialPageParam: "",
    getNextPageParam: (page) => page.nextCursor,
  });
}

export function useMyFollowUps(view: FollowUpView) {
  return useInfiniteQuery({
    queryKey: followUpKeys.mine(view),
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        api.GET("/v1/follow-ups/mine", {
          params: { query: { view, ...pageQuery(pageParam) } },
          signal,
        }),
      ),
    initialPageParam: "",
    getNextPageParam: (page) => page.nextCursor,
  });
}

/** How many are due or overdue: the clinic's for reception, a doctor's own for them. */
export function useDueCount(enabled: boolean): number | undefined {
  return useQuery({
    queryKey: followUpKeys.count(),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/follow-ups/count", { signal })),
    enabled,
  }).data?.due;
}

/** One patient's: the active ones by due date, then the others. */
export function usePatientFollowUps(patientId: string, filter: PatientFollowUpFilter = {}) {
  return useInfiniteQuery({
    queryKey: followUpKeys.ofPatient(patientId, filter),
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        api.GET("/v1/patients/{patientId}/follow-ups", {
          params: { path: { patientId }, query: { ...filter, ...pageQuery(pageParam) } },
          signal,
        }),
      ),
    initialPageParam: "",
    getNextPageParam: (page) => page.nextCursor,
  });
}

/** Read again also after a refusal, which mostly means that a colleague was first. */
function useCommand<V, R>(mutationFn: (variables: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: dayKeys.visits });
      return refreshFollowUps(qc);
    },
  });
}

const at = (followUpId: string) => ({ params: { path: { followUpId } } });
type On<B> = { id: string; body: B };
type Versioned = { expectedVersion: number };

/** The caller supplies the client-generated id, once per form, so a retry is idempotent. */
export const useCreateFollowUp = () =>
  useCommand((body: CreateFollowUpRequest) => unwrap(api.POST("/v1/follow-ups", { body })));

export const useUpdateFollowUp = () =>
  useCommand(({ id, body }: On<UpdateFollowUpRequest>) =>
    unwrap(api.PATCH("/v1/follow-ups/{followUpId}", { ...at(id), body })),
  );

export const useCompleteFollowUp = () =>
  useCommand(({ id, body }: On<Versioned>) =>
    unwrap(api.POST("/v1/follow-ups/{followUpId}/complete", { ...at(id), body })),
  );

export const useCancelFollowUp = () =>
  useCommand(({ id, body }: On<CancelFollowUpRequest>) =>
    unwrap(api.POST("/v1/follow-ups/{followUpId}/cancel", { ...at(id), body })),
  );

export const useReopenFollowUp = () =>
  useCommand(({ id, body }: On<Versioned>) =>
    unwrap(api.POST("/v1/follow-ups/{followUpId}/reopen", { ...at(id), body })),
  );

export const useLogCall = () =>
  useCommand(({ id, body }: On<LogCallRequest>) =>
    unwrap(api.POST("/v1/follow-ups/{followUpId}/calls", { ...at(id), body })),
  );
