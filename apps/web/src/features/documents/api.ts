import type {
  CorrectDocumentRequest,
  CreateDocumentRequest,
  MarkDocumentErrorRequest,
  ReplaceDocumentFileRequest,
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
import { documentKeys, type PatientDocumentFilter } from "./query-keys";
import { readFile } from "./transfer";

const PAGE = 25;

export const refreshDocuments = (qc: QueryClient): Promise<void> =>
  qc.invalidateQueries({ queryKey: documentKeys.all });

/** One patient's, newest first. */
export function usePatientDocuments(
  patientId: string,
  filter: PatientDocumentFilter = {},
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: documentKeys.ofPatient(patientId, filter),
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        api.GET("/v1/patients/{patientId}/documents", {
          params: {
            path: { patientId },
            query: { ...filter, limit: PAGE, ...(pageParam ? { cursor: pageParam } : {}) },
          },
          signal,
        }),
      ),
    initialPageParam: "",
    getNextPageParam: (page) => page.nextCursor,
    enabled,
  });
}

/** With its earlier files and its history. */
export function useDocument(documentId: string) {
  return useQuery({
    queryKey: documentKeys.detail(documentId),
    queryFn: ({ signal }) =>
      unwrap(api.GET("/v1/documents/{documentId}", { params: { path: { documentId } }, signal })),
  });
}

/** The file, in memory only and gone soon after it is closed. */
export function useDocumentFile(documentId: string, fileId: string) {
  return useQuery({
    queryKey: documentKeys.file(documentId, fileId),
    queryFn: ({ signal }) => readFile(documentId, fileId, signal),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
}

/** Read again also after a refusal, which mostly means that a colleague was first. */
export function useCommand<V, R>(mutationFn: (variables: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: dayKeys.visits });
      return refreshDocuments(qc);
    },
  });
}

const at = (documentId: string) => ({ params: { path: { documentId } } });
type On<B> = { id: string; body: B };

export const createDocument = (body: CreateDocumentRequest) =>
  unwrap(api.POST("/v1/documents", { body }));

export const replaceFile = ({ id, body }: On<ReplaceDocumentFileRequest>) =>
  unwrap(api.POST("/v1/documents/{documentId}/files", { ...at(id), body }));

export const useCorrectDocument = () =>
  useCommand(({ id, body }: On<CorrectDocumentRequest>) =>
    unwrap(api.PATCH("/v1/documents/{documentId}", { ...at(id), body })),
  );

export const useMarkDocumentError = () =>
  useCommand(({ id, body }: On<MarkDocumentErrorRequest>) =>
    unwrap(api.POST("/v1/documents/{documentId}/mark-error", { ...at(id), body })),
  );

export const useRestoreDocument = () =>
  useCommand(({ id, body }: On<{ expectedVersion: number }>) =>
    unwrap(api.POST("/v1/documents/{documentId}/restore", { ...at(id), body })),
  );
