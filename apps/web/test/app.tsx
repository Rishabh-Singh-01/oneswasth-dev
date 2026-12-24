import type { MeResponse } from "@oneswasth/shared";
import { render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeAll, beforeEach, vi } from "vitest";
import { Providers } from "../src/app/providers";
import { routes } from "../src/app/router";
import { createAppQueryClient } from "../src/features/auth/session";
import { initI18n, setLanguage } from "../src/i18n";
import { setNavigator } from "../src/lib/navigation";
import { getSupabase } from "../src/lib/supabase";
import { mockApi } from "./msw/http";
import { server } from "./msw/server";

type Listener = (event: string, session: unknown) => void;

/** A fake Supabase client: a controllable session plus spies for sign-in/out. */
function makeSupabase(initial: unknown = null) {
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

/** What `me()` lets a test choose about the signed-in user. */
export type Profile = {
  mustChangePassword?: boolean;
  access?: MeResponse["clinic"]["access"];
  roles?: MeResponse["roles"];
  language?: MeResponse["user"]["preferredLanguage"];
};

export const me = (over: Profile): MeResponse => ({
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

/** Every test starts in English, whatever the one before it switched to. */
export function startInEnglish() {
  beforeAll(async () => {
    await initI18n("en");
  });
  beforeEach(async () => {
    await setLanguage("en");
  });
}

/**
 * Gives the app a Supabase client with this session. The test file must mock `src/lib/supabase`
 * itself, because `vi.mock` only works in the file that calls it.
 */
export function fakeSession(session: unknown = SESSION) {
  const supa = makeSupabase(session);
  vi.mocked(getSupabase).mockReturnValue(supa.fake as never);
  return supa;
}

/** Opens `path` in the real app (router, gate, shell), signed in; `profile` is who that is. */
export function openAs(path: string, profile?: Profile) {
  if (profile) {
    server.use(mockApi.get("/v1/me", () => me(profile)));
  }
  fakeSession();
  return renderApp(path);
}

/** Opens `path` in the real app, with whatever session the test has set up. */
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
