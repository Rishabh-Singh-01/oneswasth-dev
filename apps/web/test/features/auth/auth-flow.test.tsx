import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { initI18n, setLanguage } from "../../../src/i18n";
import { api } from "../../../src/lib/api/client";
import { getSupabase } from "../../../src/lib/supabase";
import { makeSupabase, me, renderApp, SESSION } from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));
vi.mock("../../../src/lib/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../src/lib/api/client")>();
  return { ...actual, api: { GET: vi.fn(), POST: vi.fn() } };
});

const GET = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;
const POST = vi.mocked(api.POST) as unknown as ReturnType<typeof vi.fn>;
const ok = (data: unknown) => ({ data, response: new Response() });
const problem = (code: string, status: number) => ({
  error: { type: "about:blank", title: code, status, code, requestId: "req-1" },
  response: new Response(null, { status }),
});
const routeGet = (handlers: Record<string, () => unknown>) =>
  GET.mockImplementation(async (path: string) => {
    const h = handlers[path];
    return h ? h() : ok({ message: "hello", env: "local", version: "v1" });
  });

let supa: ReturnType<typeof makeSupabase>;
const useSupabase = (session: unknown) => {
  supa = makeSupabase(session);
  vi.mocked(getSupabase).mockReturnValue(supa.fake as never);
};

beforeAll(async () => {
  await initI18n("en");
});
beforeEach(async () => {
  GET.mockReset();
  POST.mockReset();
  await setLanguage("en");
});

describe("session gates", () => {
  it("sends a signed-out visitor from / to the login page", async () => {
    useSupabase(null);
    const { router } = renderApp("/");
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
  });

  it("shows the app for an active, ready user", async () => {
    useSupabase(SESSION);
    routeGet({ "/v1/me": () => ok(me({})) });
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "Setup Summary" })).toBeInTheDocument();
  });

  it("forces the change-password screen, and nothing else is reachable", async () => {
    useSupabase(SESSION);
    routeGet({ "/v1/me": () => ok(me({ mustChangePassword: true })) });
    const { router } = renderApp("/");
    expect(
      await screen.findByRole("heading", { name: "Change your password" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/change-password");
    expect(screen.getByLabelText("Temporary password")).toBeInTheDocument();
  });

  it("must-change wins over an inactive clinic (same order as the API)", async () => {
    useSupabase(SESSION);
    routeGet({ "/v1/me": () => ok(me({ mustChangePassword: true, access: "inactive" })) });
    const { router } = renderApp("/inactive");
    await screen.findByRole("heading", { name: "Change your password" });
    expect(router.state.location.pathname).toBe("/change-password");
  });

  it("shows the inactive-clinic gate without nav, and no suspension reason", async () => {
    useSupabase(SESSION);
    routeGet({ "/v1/me": () => ok(me({ access: "suspended" })) });
    const { router } = renderApp("/");
    expect(
      await screen.findByRole("heading", { name: "Clinic access is suspended" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/inactive");
    expect(screen.getAllByText(/Arogya Clinic/).length).toBeGreaterThan(0);
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("'Check again' lets the user in once the clinic is active", async () => {
    useSupabase(SESSION);
    let access: "inactive" | "active" = "inactive";
    routeGet({ "/v1/me": () => ok(me({ access })) });
    renderApp("/inactive");
    await screen.findByRole("heading", { name: "Clinic access is paused" });
    access = "active";
    await userEvent.click(await screen.findByRole("button", { name: "Check again" }));
    expect(await screen.findByRole("heading", { name: "Setup Summary" })).toBeInTheDocument();
  });

  it("an active user cannot sit on /inactive or /change-password", async () => {
    useSupabase(SESSION);
    routeGet({ "/v1/me": () => ok(me({})) });
    const { router } = renderApp("/inactive");
    await screen.findByRole("heading", { name: "Setup Summary" });
    expect(router.state.location.pathname).toBe("/setup");
  });

  it("shows a retry (not a sign-out) when /me fails on the server", async () => {
    useSupabase(SESSION);
    routeGet({ "/v1/me": () => problem("internal_error", 500) });
    renderApp("/");
    expect(await screen.findByRole("alert")).toHaveTextContent(/something went wrong/i);
    expect(supa.fake.auth.signOut).not.toHaveBeenCalled();
  });

  it("shows a retry (not a sign-out) when /me answers service_unavailable (auth outage)", async () => {
    useSupabase(SESSION);
    routeGet({ "/v1/me": () => problem("service_unavailable", 503) });
    renderApp("/");
    expect(await screen.findByRole("alert")).toHaveTextContent(/temporarily unavailable/i);
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(supa.fake.auth.signOut).not.toHaveBeenCalled();
  });

  it("signs out with the expired notice when /me answers unauthorized", async () => {
    useSupabase(SESSION);
    routeGet({ "/v1/me": () => problem("unauthorized", 401) });
    const { router } = renderApp("/");
    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
    expect(supa.fake.auth.signOut).toHaveBeenCalled();
    expect(
      await screen.findByText("Your session expired. Please sign in again."),
    ).toBeInTheDocument();
  });

  it("a deactivated account is signed out with the deactivated notice", async () => {
    useSupabase(SESSION);
    routeGet({ "/v1/me": () => problem("account_deactivated", 403) });
    const { router } = renderApp("/");
    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
    expect(await screen.findByText(/has been deactivated/)).toBeInTheDocument();
  });
});

describe("login", () => {
  const fill = async (mobile: string, password: string) => {
    await userEvent.type(screen.getByLabelText("Mobile number"), mobile);
    await userEvent.type(screen.getByLabelText("Password"), password);
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
  };

  it("signs in with the email derived from the normalized mobile", async () => {
    useSupabase(null);
    renderApp("/login");
    await screen.findByRole("heading", { name: "Sign in" });
    await fill("98765 43210", "Secret123");
    await waitFor(() =>
      expect(supa.fake.auth.signInWithPassword).toHaveBeenCalledWith({
        email: "919876543210@users.oneswasth.internal",
        password: "Secret123",
      }),
    );
  });

  it("rejects an invalid mobile before calling Supabase", async () => {
    useSupabase(null);
    renderApp("/login");
    await screen.findByRole("heading", { name: "Sign in" });
    await fill("12345", "Secret123");
    expect(await screen.findByText("Enter a valid 10-digit mobile number")).toBeInTheDocument();
    expect(supa.fake.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: 400, code: "invalid_credentials" }, "Incorrect mobile number or password."],
    [
      { status: 400, code: "user_banned" },
      "This account has been deactivated. Contact your clinic administrator.",
    ],
    [
      { status: 429, code: "over_request_rate_limit" },
      "Too many attempts. Please wait a minute and try again.",
    ],
    [{ status: 0 }, "Could not reach the server. Check your connection and try again."],
  ])("shows the right notice for %j", async (err, text) => {
    useSupabase(null);
    supa.fake.auth.signInWithPassword.mockResolvedValue({ error: err } as never);
    renderApp("/login");
    await screen.findByRole("heading", { name: "Sign in" });
    await fill("9876543210", "Secret123");
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it("redirects away when already signed in", async () => {
    useSupabase(SESSION);
    routeGet({ "/v1/me": () => ok(me({})) });
    const { router } = renderApp("/login");
    await screen.findByRole("heading", { name: "Setup Summary" });
    expect(router.state.location.pathname).toBe("/setup");
  });

  it("explains an expired session from the URL", async () => {
    useSupabase(null);
    renderApp("/login?reason=expired");
    expect(await screen.findByRole("alert")).toHaveTextContent("Your session expired");
  });
});

describe("forced change-password", () => {
  const open = async () => {
    useSupabase(SESSION);
    routeGet({ "/v1/me": () => ok(me({ mustChangePassword: true })) });
    const { router } = renderApp("/change-password");
    await screen.findByRole("heading", { name: "Change your password" });
    return router;
  };
  const type = async (cur: string, next: string, confirm: string) => {
    await userEvent.type(screen.getByLabelText("Temporary password"), cur);
    await userEvent.type(screen.getByLabelText("New password"), next);
    await userEvent.type(screen.getByLabelText("Confirm new password"), confirm);
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
  };

  it("checks the confirmation locally and sends nothing", async () => {
    await open();
    await type("Temp12345", "Newpass123", "Newpass124");
    expect(await screen.findByText("The passwords do not match.")).toBeInTheDocument();
    expect(POST).not.toHaveBeenCalled();
  });

  it("rejects a weak or unchanged password locally", async () => {
    await open();
    await type("Temp12345", "short", "short");
    expect(
      await screen.findByText(/8 to 72 characters/, { selector: "p.text-error" }),
    ).toBeInTheDocument();
    expect(POST).not.toHaveBeenCalled();
  });

  it("sends the change, then opens the app once /me no longer says must-change", async () => {
    await open();
    POST.mockResolvedValue({ response: new Response(null, { status: 204 }) });
    routeGet({ "/v1/me": () => ok(me({ mustChangePassword: false })) });
    await type("Temp12345", "Newpass123", "Newpass123");
    await waitFor(() =>
      expect(POST).toHaveBeenCalledWith("/v1/me/password", {
        body: { currentPassword: "Temp12345", newPassword: "Newpass123" },
      }),
    );
    expect(await screen.findByRole("heading", { name: "Setup Summary" })).toBeInTheDocument();
    // the old access token was revoked by the change: a fresh one is fetched before /me is read
    expect(supa.fake.auth.refreshSession).toHaveBeenCalledTimes(1);
  });

  it("signs out with the expired notice when the session cannot be refreshed after the change", async () => {
    const router = await open();
    POST.mockResolvedValue({ response: new Response(null, { status: 204 }) });
    supa.fake.auth.refreshSession.mockResolvedValueOnce({
      data: { session: null },
      error: { message: "refresh_token_not_found" },
    } as never);
    await type("Temp12345", "Newpass123", "Newpass123");
    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
    expect(supa.fake.auth.signOut).toHaveBeenCalled();
    expect(
      await screen.findByText("Your session expired. Please sign in again."),
    ).toBeInTheDocument();
  });

  it("puts a wrong current password on its own field", async () => {
    await open();
    POST.mockResolvedValue(problem("current_password_incorrect", 400));
    await type("Wrong12345", "Newpass123", "Newpass123");
    expect(await screen.findByText("The current password is incorrect.")).toBeInTheDocument();
  });

  it("shows other problems (e.g. rate limit) as an alert", async () => {
    await open();
    POST.mockResolvedValue(problem("rate_limited", 429));
    await type("Temp12345", "Newpass123", "Newpass123");
    expect(await screen.findByRole("alert")).toHaveTextContent(/too many requests/i);
  });
});
