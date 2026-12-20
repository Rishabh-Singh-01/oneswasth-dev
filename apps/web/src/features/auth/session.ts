import type { QueryClient } from "@tanstack/react-query";
import { navigateTo } from "../../lib/navigation";
import { createQueryClient } from "../../lib/query-client";
import { getSupabase } from "../../lib/supabase";
import { routeProblem } from "./handle-problem";
import { type LogoutReason, performLogout } from "./logout";
import { ME_KEY } from "./query-keys";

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

/** A client wired to the app's global problem handler (sign-out, redirects). */
export function createAppQueryClient(): QueryClient {
  return createQueryClient({
    onProblem: (error, { queryKey }) =>
      routeProblem(
        error,
        { isMeQuery: queryKey?.[0] === ME_KEY[0] },
        {
          logout: (reason) => void logout(reason),
          navigate: navigateTo,
          refreshMe: () => void queryClient.invalidateQueries({ queryKey: ME_KEY }),
        },
      ),
  });
}

/** The app's single client, so logout can empty the same cache the UI reads. */
export const queryClient = createAppQueryClient();
