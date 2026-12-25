import { beforeEach, describe, expect, it, vi } from "vitest";

type Listener = (event: string, session: { access_token: string } | null) => void;

const made = vi.hoisted(() => ({
  auth: vi.fn(),
  realtime: vi.fn(),
  setAuth: vi.fn(async () => undefined),
  listeners: [] as unknown[],
  session: null as { access_token: string } | null,
}));

vi.mock("../../src/config", () => ({
  config: {
    supabase: { url: "https://abc.supabase.co", publishableKey: "pk", isConfigured: true },
  },
}));
vi.mock("@supabase/auth-js", () => ({
  AuthClient: class {
    constructor(options: unknown) {
      made.auth(options);
    }
    getSession = async () => ({ data: { session: made.session } });
    onAuthStateChange = (listener: unknown) => made.listeners.push(listener);
  },
}));
vi.mock("@supabase/realtime-js", () => ({
  RealtimeClient: class {
    constructor(url: string, options: unknown) {
      made.realtime(url, options);
    }
    setAuth = made.setAuth;
  },
}));

/** A new client each time: the module keeps one. */
async function load() {
  vi.resetModules();
  return (await import("../../src/lib/supabase")).getSupabase();
}

beforeEach(() => {
  vi.clearAllMocks();
  made.listeners.length = 0;
  made.session = null;
});

describe("the Supabase client", () => {
  it("keeps the session where it always was, so nobody is signed out", async () => {
    await load();
    expect(made.auth).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "https://abc.supabase.co/auth/v1",
        headers: { Authorization: "Bearer pk", apikey: "pk" },
        storageKey: "oneswasth.auth",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      }),
    );
    expect(made.realtime).not.toHaveBeenCalled();
  });

  it("connects live signals once, with the token of the session", async () => {
    const supabase = await load();
    const [first, second] = await Promise.all([supabase.loadRealtime(), supabase.loadRealtime()]);
    expect(first).toBe(second);
    expect(made.realtime).toHaveBeenCalledTimes(1);
    const [url, options] = made.realtime.mock.calls[0] as [
      string,
      { params: unknown; accessToken: () => Promise<string> },
    ];
    expect(url).toBe("wss://abc.supabase.co/realtime/v1");
    expect(options.params).toEqual({ apikey: "pk" });
    expect(await options.accessToken()).toBe("pk");
    made.session = { access_token: "t1" };
    expect(await options.accessToken()).toBe("t1");
  });

  it("hands the connection each new token once, and takes it back at sign-out", async () => {
    await (await load()).loadRealtime();
    const emit = made.listeners[0] as Listener;
    emit("INITIAL_SESSION", { access_token: "t1" });
    emit("SIGNED_IN", { access_token: "t1" });
    emit("TOKEN_REFRESHED", { access_token: "t2" });
    emit("SIGNED_OUT", null);
    expect(made.setAuth.mock.calls).toEqual([["t1"], ["t2"], []]);
  });
});
