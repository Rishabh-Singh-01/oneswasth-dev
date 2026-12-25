import type { AddNoteRequest, VisitDetail } from "@oneswasth/shared";
import {
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api, unwrap } from "../../lib/api/client";
import { visitKeys } from "./query-keys";

export const refreshVisits = (qc: QueryClient): Promise<void> =>
  qc.invalidateQueries({ queryKey: visitKeys.all });

export function useVisit(visitId: string) {
  return useQuery({
    queryKey: visitKeys.detail(visitId),
    queryFn: ({ signal }) =>
      unwrap(api.GET("/v1/visits/{visitId}", { params: { path: { visitId } }, signal })),
  });
}

/** Every visit of a patient, newest first. */
export function useVisitHistory(patientId: string) {
  return useInfiniteQuery({
    queryKey: visitKeys.history(patientId),
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        api.GET("/v1/patients/{patientId}/visits", {
          params: {
            path: { patientId },
            query: { limit: 25, ...(pageParam ? { cursor: pageParam } : {}) },
          },
          signal,
        }),
      ),
    initialPageParam: "",
    getNextPageParam: (page) => page.nextCursor,
  });
}

/** Today's visit of a patient, unless it was cancelled: the newest one, if they came twice. */
export function useTodayVisitOf(patientId: string) {
  const newest = useVisitHistory(patientId).data?.pages[0];
  return newest?.items.find((v) => v.clinicDate === newest.clinicDate && v.status !== "cancelled");
}

export function usePreviousVisit(patientId: string) {
  return useQuery({
    queryKey: visitKeys.previous(patientId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET("/v1/patients/{patientId}/visits", {
          params: { path: { patientId }, query: { status: "completed", limit: 1 } },
          signal,
        }),
      ),
  });
}

export function useAddNote(visitId: string) {
  const qc = useQueryClient();
  const queryKey = visitKeys.detail(visitId);
  return useMutation({
    mutationFn: (body: AddNoteRequest) =>
      unwrap(api.POST("/v1/visits/{visitId}/notes", { params: { path: { visitId } }, body })),
    // On screen at once, so the text does not vanish between the box and the list.
    onSuccess: (note) => {
      const updatedAt = qc.getQueryState(queryKey)?.dataUpdatedAt; // belongs to its `serverTime`
      qc.setQueryData<VisitDetail>(
        queryKey,
        (visit) =>
          visit && { ...visit, notes: [...visit.notes.filter((n) => n.id !== note.id), note] },
        updatedAt === undefined ? {} : { updatedAt },
      );
    },
    // Also after a refusal: the visit may have changed while the note was written.
    onSettled: () => void refreshVisits(qc),
  });
}
