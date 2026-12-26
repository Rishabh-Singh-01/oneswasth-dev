import {
  type CreatePatientRequest,
  FindDuplicatesRequest,
  type SuggestCorrectionRequest,
  type UpdatePatientRequest,
} from "@oneswasth/shared";
import {
  keepPreviousData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api, unwrap } from "../../lib/api/client";
import { patientKeys } from "./query-keys";

/** The rows say what is due, which others change: read them again the next time they are shown. */
export const outdatePatientLists = (qc: QueryClient): Promise<void> =>
  qc.invalidateQueries({ queryKey: patientKeys.searches(), refetchType: "none" });

/**
 * Patients matching `query` (all of them when it is empty), newest first. The last results stay
 * while the next ones load, so the table does not flicker as someone types. `followUpDue`: only
 * those with a due or overdue follow-up.
 */
export function usePatientSearch(query: string, followUpDue = false) {
  return useInfiniteQuery({
    queryKey: patientKeys.search(query, followUpDue),
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        api.POST("/v1/patients/search", {
          body: {
            limit: 25,
            ...(query ? { query } : {}),
            ...(followUpDue ? { followUpDue } : {}),
            ...(pageParam ? { cursor: pageParam } : {}),
          },
          signal,
        }),
      ),
    initialPageParam: "",
    getNextPageParam: (page) => page.nextCursor,
    placeholderData: keepPreviousData,
  });
}

/** The patients the signed-in doctor saw last. */
export function useRecentlySeen() {
  return useQuery({
    queryKey: patientKeys.recentlySeen(),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/patients/recently-seen", { signal })),
  });
}

export function usePatientCount() {
  return useQuery({
    queryKey: patientKeys.count(),
    queryFn: () => unwrap(api.GET("/v1/patients/count")),
  });
}

export function usePatient(patientId: string) {
  return useQuery({
    queryKey: patientKeys.detail(patientId),
    queryFn: () => unwrap(api.GET("/v1/patients/{patientId}", { params: { path: { patientId } } })),
  });
}

/** Existing patients who may be the person described by `probe` (a request body as JSON text). */
export function useDuplicates(probe: string) {
  return useQuery({
    queryKey: patientKeys.duplicates(probe),
    queryFn: ({ signal }) =>
      unwrap(
        api.POST("/v1/patients/find-duplicates", {
          body: FindDuplicatesRequest.parse(JSON.parse(probe)),
          signal,
        }),
      ),
    enabled: probe !== "",
    placeholderData: probe ? keepPreviousData : undefined,
  });
}

export function useRegisterPatient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreatePatientRequest) => unwrap(api.POST("/v1/patients", { body })),
    // After a refusal the matches on screen are out of date, so they are read again too. Not
    // awaited: the form must not wait for a check that would now find the patient just created.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: patientKeys.all });
    },
  });
}

export function useUpdatePatient(patientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdatePatientRequest) =>
      unwrap(api.PATCH("/v1/patients/{patientId}", { params: { path: { patientId } }, body })),
    onSuccess: (patient) => {
      qc.setQueryData(patientKeys.detail(patientId), patient);
      return qc.invalidateQueries({ queryKey: patientKeys.all });
    },
  });
}

/** Open suggestions of the whole clinic, oldest first (receptionist). */
export function useOpenCorrections(options: { enabled?: boolean } = {}) {
  return useInfiniteQuery({
    queryKey: patientKeys.corrections(),
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET("/v1/patient-corrections", {
          params: { query: { limit: 100, ...(pageParam ? { cursor: pageParam } : {}) } },
        }),
      ),
    initialPageParam: "",
    getNextPageParam: (page) => page.nextCursor,
    ...options,
  });
}

/** The caller supplies the client-generated id, once per dialog open, so a retry is idempotent. */
export function useSuggestCorrection(patientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SuggestCorrectionRequest) =>
      unwrap(
        api.POST("/v1/patients/{patientId}/corrections", { params: { path: { patientId } }, body }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: patientKeys.detail(patientId) }),
  });
}

export function useResolveCorrection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ correctionId, action }: { correctionId: string; action: "apply" | "dismiss" }) =>
      unwrap(
        api.POST(`/v1/patient-corrections/{correctionId}/${action}`, {
          params: { path: { correctionId } },
        }),
      ),
    // Also after a refusal: a colleague may have resolved it first.
    onSettled: () => qc.invalidateQueries({ queryKey: patientKeys.all }),
  });
}
