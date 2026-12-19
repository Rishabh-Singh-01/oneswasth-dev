import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { navigateTo } from "../app/navigation";
import { routeProblem } from "../auth/handle-problem";
import { type LogoutReason, performLogout } from "../auth/logout";
import { ApiError } from "./api/client";
import { getSupabase } from "./supabase";

/** Sign out this device using the real Supabase client, cache and storages. */
export function logout(reason?: LogoutReason): Promise<void> {
  return performLogout(
    {
      signOut: () => getSupabase().auth.signOut({ scope: "local" }),
      queryClient,
      storages: [localStorage, sessionStorage],
      navigate: navigateTo,
    },
    reason,
  );
}

const deps = {
  logout: (reason?: LogoutReason) => void logout(reason),
  navigate: navigateTo,
  refreshMe: () => void queryClient.invalidateQueries({ queryKey: ["me"] }),
};

/** A 4xx will not fix itself on retry (and 401/403 mean we are about to sign out or redirect). */
const retry = (count: number, error: unknown): boolean =>
  !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 1;

export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) =>
        routeProblem(error, { isMeQuery: query.queryKey[0] === "me" }, deps),
    }),
    mutationCache: new MutationCache({ onError: (error) => routeProblem(error, {}, deps) }),
    defaultOptions: { queries: { staleTime: 15_000, retry, refetchOnWindowFocus: true } },
  });
}

/** The app's single client, so logout can empty the same cache the UI reads. */
export const queryClient = createQueryClient();
