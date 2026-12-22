import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { initI18n, setLanguage } from "../../../src/i18n";
import { getSupabase } from "../../../src/lib/supabase";
import { mockApi, noContent, problem } from "../../msw/http";
import { server } from "../../msw/server";
import { makeSupabase, me, renderApp, SESSION } from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

/** Serve `GET /v1/me` for this test; `reply` may be a body, a function, or `problem(...)`. */
const serveMe = (reply: Parameters<typeof mockApi.get<"/v1/me">>[1]) =>
  server.use(mockApi.get("/v1/me", reply));

let supa: ReturnType<typeof makeSupabase>;
const useSupabase = (session: unknown) => {
  supa = makeSupabase(session);
  vi.mocked(getSupabase).mockReturnValue(supa.fake as never);
};

beforeAll(async () => {
  await initI18n("en");
});
beforeEach(async () => {
  await setLanguage("en");
});

describe("session gates", () => {
  it("sends a signed-out visitor from / to the login page", async () => {
    useSupabase(null);
    const { router } = renderApp("/");
    expect(
      await screen.findByRole("heading", { name: "Sign in to your clinic" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
  });

  it("shows the app for an active, ready user", async () => {
    useSupabase(SESSION);
    serveMe(() => me({}));
    renderApp("/");
    expect(
      await screen.findByRole("heading", { name: "Clinic setup summary" }),
    ).toBeInTheDocument();
  });

  it("forces the change-password screen, and nothing else is reachable", async () => {
    useSupabase(SESSION);
    serveMe(() => me({ mustChangePassword: true }));
    const { router } = renderApp("/");
    expect(
      await screen.findByRole("heading", { name: "Change your password" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/change-password");
    expect(screen.getByLabelText("Temporary password")).toBeInTheDocument();
  });

  it("must-change wins over an inactive clinic (same order as the API)", async () => {
    useSupabase(SESSION);
    serveMe(() => me({ mustChangePassword: true, access: "inactive" }));
    const { router } = renderApp("/inactive");
    await screen.findByRole("heading", { name: "Change your password" });
    expect(router.state.location.pathname).toBe("/change-password");
  });

  it("shows the inactive-clinic gate without nav, and no suspension reason", async () => {
    useSupabase(SESSION);
    serveMe(() => me({ access: "suspended", roles: ["receptionist"] }));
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
    serveMe(() => me({ access, roles: ["receptionist"] }));
    renderApp("/inactive");
    await screen.findByRole("heading", { name: "Clinic access is paused" });
    access = "active";
    await userEvent.click(await screen.findByRole("button", { name: "Check again" }));
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
  });

  it("an active user cannot sit on /inactive or /change-password", async () => {
    useSupabase(SESSION);
    serveMe(() => me({}));
    const { router } = renderApp("/inactive");
    await screen.findByRole("heading", { name: "Clinic setup summary" });
    expect(router.state.location.pathname).toBe("/setup");
  });

  it("shows a retry (not a sign-out) when /me fails on the server", async () => {
    useSupabase(SESSION);
    serveMe(() => problem("internal_error", 500));
    renderApp("/");
    expect(await screen.findByRole("alert")).toHaveTextContent(/something went wrong/i);
    expect(supa.fake.auth.signOut).not.toHaveBeenCalled();
  });

  it("shows a retry (not a sign-out) when /me answers service_unavailable (auth outage)", async () => {
    useSupabase(SESSION);
    serveMe(() => problem("service_unavailable", 503));
    renderApp("/");
    expect(await screen.findByRole("alert")).toHaveTextContent(/temporarily unavailable/i);
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(supa.fake.auth.signOut).not.toHaveBeenCalled();
  });

  it("signs out with the expired notice when /me answers unauthorized", async () => {
    useSupabase(SESSION);
    serveMe(() => problem("unauthorized", 401));
    const { router } = renderApp("/");
    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
    expect(supa.fake.auth.signOut).toHaveBeenCalled();
    expect(
      await screen.findByText("Your session expired. Please sign in again."),
    ).toBeInTheDocument();
  });

  it("a deactivated account is signed out with the deactivated notice", async () => {
    useSupabase(SESSION);
    serveMe(() => problem("account_deactivated", 403));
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
    await screen.findByRole("heading", { name: "Sign in to your clinic" });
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
    await screen.findByRole("heading", { name: "Sign in to your clinic" });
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
    await screen.findByRole("heading", { name: "Sign in to your clinic" });
    await fill("9876543210", "Secret123");
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it("redirects away when already signed in", async () => {
    useSupabase(SESSION);
    serveMe(() => me({}));
    const { router } = renderApp("/login");
    await screen.findByRole("heading", { name: "Clinic setup summary" });
    expect(router.state.location.pathname).toBe("/setup");
  });

  it("explains an expired session from the URL", async () => {
    useSupabase(null);
    renderApp("/login?reason=expired");
    expect(await screen.findByRole("alert")).toHaveTextContent("Your session expired");
  });
});

describe("forced change-password", () => {
  /** Serve `POST /v1/me/password`; every request body it receives is recorded in `received`. */
  const received = vi.fn();
  const servePassword = (reply: () => Response = noContent) =>
    server.use(
      mockApi.post("/v1/me/password", ({ body }) => {
        received(body);
        return reply();
      }),
    );
  beforeEach(() => received.mockReset());

  const open = async () => {
    useSupabase(SESSION);
    serveMe(() => me({ mustChangePassword: true }));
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
    servePassword();
    await type("Temp12345", "Newpass123", "Newpass124");
    expect(await screen.findByText("The passwords do not match.")).toBeInTheDocument();
    expect(received).not.toHaveBeenCalled();
  });

  it("rejects a weak or unchanged password locally", async () => {
    await open();
    servePassword();
    await type("Temp12345", "short", "short");
    expect(
      await screen.findByText(/8 to 72 characters/, { selector: "p.text-error" }),
    ).toBeInTheDocument();
    expect(received).not.toHaveBeenCalled();
  });

  it("sends the change, then opens the app once /me no longer says must-change", async () => {
    await open();
    servePassword();
    serveMe(() => me({ mustChangePassword: false }));
    await type("Temp12345", "Newpass123", "Newpass123");
    await waitFor(() =>
      expect(received).toHaveBeenCalledWith({
        currentPassword: "Temp12345",
        newPassword: "Newpass123",
      }),
    );
    expect(
      await screen.findByRole("heading", { name: "Clinic setup summary" }),
    ).toBeInTheDocument();
    // the old access token was revoked by the change: a fresh one is fetched before /me is read
    expect(supa.fake.auth.refreshSession).toHaveBeenCalledTimes(1);
  });

  it("signs out with the expired notice when the session cannot be refreshed after the change", async () => {
    const router = await open();
    servePassword();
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
    servePassword(() => problem("current_password_incorrect", 400));
    await type("Wrong12345", "Newpass123", "Newpass123");
    expect(await screen.findByText("The current password is incorrect.")).toBeInTheDocument();
  });

  it("shows other problems (e.g. rate limit) as an alert", async () => {
    await open();
    servePassword(() => problem("rate_limited", 429));
    await type("Temp12345", "Newpass123", "Newpass123");
    expect(await screen.findByRole("alert")).toHaveTextContent(/too many requests/i);
  });
});

describe("auth screens (v2 split layout)", () => {
  it("login: brand panel, language toggle, +91 prefix, no activation link", async () => {
    useSupabase(null);
    renderApp("/login");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Sign in to your clinic" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: /Digitise the friction/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "हिन्दी" })).toBeInTheDocument();
    expect(screen.getByText("+91")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /activat/i })).toBeNull();
  });

  it("login: 'Forgot password?' toggles the help text", async () => {
    useSupabase(null);
    renderApp("/login");
    const toggle = await screen.findByRole("button", { name: "Forgot password?" });
    expect(screen.queryByText(/Ask your clinic administrator/)).toBeNull();
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/Ask your clinic administrator/)).toBeInTheDocument();
  });

  it("login: a notice banner has a title and a body", async () => {
    useSupabase(null);
    renderApp("/login?reason=expired");
    expect(await screen.findByText("Session expired")).toBeInTheDocument();
    expect(screen.getByText("Your session expired. Please sign in again.")).toBeInTheDocument();
  });

  it("inactive: user chip, contact-support toggle and signed-in footer (no reference code)", async () => {
    useSupabase(SESSION);
    serveMe(() => me({ access: "inactive", roles: ["receptionist"] }));
    renderApp("/inactive");
    await screen.findByRole("heading", { level: 1, name: "Clinic access is paused" });
    expect(screen.getByText("Account active")).toBeInTheDocument();
    expect(screen.getByText(/Signed in as .* · Arogya Clinic/)).toBeInTheDocument();
    expect(screen.queryByText(/REF:/)).toBeNull();
    const contact = screen.getByRole("button", { name: "Contact OneSwasth support" });
    expect(screen.queryByRole("region", { name: "Support details" })).toBeNull();
    await userEvent.click(contact);
    expect(screen.getByRole("region", { name: "Support details" })).toBeInTheDocument();
  });
});
