import type { MeResponse } from "@oneswasth/shared";
import { render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { vi } from "vitest";
import { Providers } from "../../../src/app/providers";
import { routes } from "../../../src/app/router";
import { createAppQueryClient } from "../../../src/features/auth/session";
import { setNavigator } from "../../../src/lib/navigation";

export type Listener = (event: string, session: unknown) => void;

/** A fake Supabase client: a controllable session plus spies for sign-in/out. */
export function makeSupabase(initial: unknown = null) {
  let session: unknown = initial;
  let listener: Listener | undefined;
  const fake = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session } })),
      onAuthStateChange: vi.fn((cb: Listener) => {
        listener = cb;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      }),
      refreshSession: vi.fn(async () => ({ data: { session }, error: null })),
      signInWithPassword: vi.fn(async () => ({ error: null })),
      signOut: vi.fn(async () => {
        handle.emit("SIGNED_OUT", null); // like the real client
        return { error: null };
      }),
    },
  };
  const handle = {
    fake,
    emit(event: string, next: unknown) {
      session = next;
      listener?.(event, next);
    },
  };
  return handle;
}

export const SESSION = { access_token: "tok", user: { id: "u1" } };

export const me = (over: {
  mustChangePassword?: boolean;
  access?: MeResponse["clinic"]["access"];
  roles?: MeResponse["roles"];
  language?: MeResponse["user"]["preferredLanguage"];
}): MeResponse => ({
  user: {
    id: "00000000-0000-7000-8000-000000000001",
    fullName: "Priya Nair",
    mobileE164: "+919000000001",
    preferredLanguage: over.language ?? "en",
    mustChangePassword: over.mustChangePassword ?? false,
  },
  roles: over.roles ?? ["owner"],
  clinic: {
    id: "00000000-0000-7000-8000-000000000002",
    code: "demo",
    name: "Arogya Clinic",
    timezone: "Asia/Kolkata",
    access: over.access ?? "active",
  },
});

export function renderApp(path: string) {
  // The real client factory, so the global problem handler is wired exactly as in the app.
  const queryClient = createAppQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  setNavigator((to, opts) => void router.navigate(to, opts));
  render(
    <Providers queryClient={queryClient}>
      <RouterProvider router={router} />
    </Providers>,
  );
  return { router, queryClient };
}
