import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { ApiError } from "./api/client";

/** Where a failed query or mutation came from. Mutations have no key. */
export type ProblemSource = { queryKey?: readonly unknown[] };

/** A 4xx will not fix itself on retry (and 401/403 mean we are about to sign out or redirect). */
const retry = (count: number, error: unknown): boolean =>
  !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 1;

/**
 * The app's query client. `onProblem` sees every failed query and mutation (the global problem
 * handler); this module knows nothing about sessions or routes.
 */
export function createQueryClient(opts: {
  onProblem: (error: unknown, source: ProblemSource) => void;
}): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => opts.onProblem(error, { queryKey: query.queryKey }),
    }),
    mutationCache: new MutationCache({ onError: (error) => opts.onProblem(error, {}) }),
    defaultOptions: {
      queries: { staleTime: 15_000, retry, refetchOnWindowFocus: true },
      // Without a network a change fails at once. The default would hold it back and send it
      // later, when the queue may look different (invariant 17).
      mutations: { networkMode: "always" },
    },
  });
}
