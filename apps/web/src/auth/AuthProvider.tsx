import type { Session } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import { Outlet } from "react-router";
import { getSupabase } from "../lib/supabase";

export type AuthState =
  { status: "loading" } | { status: "signedOut" } | { status: "signedIn"; session: Session };

const AuthContext = createContext<AuthState>({ status: "loading" });

/**
 * Tracks the Supabase session. The session proves who you are; everything else (roles, clinic,
 * access) comes from `GET /v1/me`. A sign-out that happens elsewhere (another tab) empties the
 * query cache here, so clinic data never outlives the session.
 */
export function AuthProvider({ children }: { children?: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: "loading" });

  useEffect(() => {
    const { auth } = getSupabase();
    let active = true;
    const apply = (session: Session | null) => {
      if (!active) return;
      setState(session ? { status: "signedIn", session } : { status: "signedOut" });
    };
    void auth.getSession().then(({ data }) => apply(data.session));
    // Only synchronous work in this callback (supabase-js can deadlock on awaited calls here).
    const { data } = auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") queryClient.clear();
      apply(session);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [queryClient]);

  const value = useMemo(() => state, [state]);
  return <AuthContext value={value}>{children ?? <Outlet />}</AuthContext>;
}

export const useAuth = (): AuthState => useContext(AuthContext);
