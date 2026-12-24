import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { initI18n, setLanguage } from "../../src/i18n";
import { api } from "../../src/lib/api/client";
import { getSupabase } from "../../src/lib/supabase";
import { makeSupabase, me, renderApp, SESSION } from "../features/auth/helpers";
import { CLINIC, HOURS } from "../features/setup/helpers";

vi.mock("../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));
vi.mock("../../src/lib/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/lib/api/client")>();
  return { ...actual, api: { GET: vi.fn(), POST: vi.fn(), PATCH: vi.fn() } };
});

const GET = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;
const PATCH = vi.mocked(api.PATCH) as unknown as ReturnType<typeof vi.fn>;
const ok = (data: unknown) => ({ data, response: new Response() });
const problem = (code: string, status: number) => ({
  error: { type: "about:blank", title: code, status, code, requestId: "req-1" },
  response: new Response(null, { status }),
});

let supa: ReturnType<typeof makeSupabase>;
const signIn = (profile: Parameters<typeof me>[0]) => {
  supa = makeSupabase(SESSION);
  vi.mocked(getSupabase).mockReturnValue(supa.fake as never);
  GET.mockImplementation(async (path: string) => ok(serve(path, profile)));
};
/** What the API answers for each path; everything else is the signed-in user. */
const serve = (path: string, profile: Parameters<typeof me>[0]) => {
  if (path === "/v1/clinic/setup") {
    return { status: "setup_incomplete", isComplete: false, items: [] };
  }
  if (path === "/v1/clinic") {
    return CLINIC;
  }
  if (path === "/v1/clinic/hours") {
    return HOURS;
  }
  if (["/v1/doctors", "/v1/receptionists", "/v1/clinic/date-exceptions"].includes(path)) {
    return { items: [] };
  }
  return me(profile);
};
/** The visible label of a rail link (its icon ligature is a separate, hidden span). */
const label = (a: HTMLElement) => a.lastChild?.textContent;
const rail = () => screen.getAllByRole("navigation", { name: "Main navigation" })[0] as HTMLElement;

beforeAll(async () => {
  await initI18n("en");
});
beforeEach(async () => {
  GET.mockReset();
  PATCH.mockReset();
  localStorage.clear();
  await setLanguage("en");
});

describe("role navigation", () => {
  it("receptionist sees the front-desk links and none of the others", async () => {
    signIn({ roles: ["receptionist"] });
    renderApp("/");
    await screen.findByRole("heading", { name: "Dashboard" });
    const links = within(rail()).getAllByRole("link").map(label);
    expect(links).toEqual([
      "Dashboard",
      "Queue",
      "Patients",
      "Appointments",
      "Follow-ups",
      "Clinic settings",
    ]);
  });

  it("doctor sees own-practice links", async () => {
    signIn({ roles: ["doctor"] });
    renderApp("/");
    await screen.findByRole("heading", { name: "Dashboard" });
    const names = within(rail()).getAllByRole("link").map(label);
    expect(names).toContain("My queue");
    expect(names).not.toContain("Doctors");
    expect(names).not.toContain("Queue");
  });

  it("owner sees clinic setup and lands on the setup summary", async () => {
    signIn({ roles: ["owner"] });
    const { router } = renderApp("/");
    await screen.findByRole("heading", { name: "Setup summary" });
    expect(router.state.location.pathname).toBe("/setup");
    expect(within(rail()).getByRole("link", { name: "Receptionists" })).toBeInTheDocument();
    expect(within(rail()).queryByRole("link", { name: "Patients" })).toBeNull();
  });

  it("owner + doctor switch between two rails", async () => {
    signIn({ roles: ["owner", "doctor"] });
    const { router } = renderApp("/");
    await screen.findByRole("heading", { name: "Dashboard" });
    expect(within(rail()).getByRole("link", { name: "My queue" })).toBeInTheDocument();
    expect(within(rail()).queryByRole("link", { name: "Clinic profile" })).toBeNull();

    await userEvent.click(within(rail()).getByRole("link", { name: "Clinic settings" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/setup"));
    expect(within(rail()).getByRole("link", { name: "Clinic profile" })).toBeInTheDocument();
    expect(within(rail()).queryByRole("link", { name: "My queue" })).toBeNull();
    expect(within(rail()).getByText("Setup")).toBeInTheDocument();

    await userEvent.click(within(rail()).getByRole("link", { name: "My doctor workspace" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard"));
  });

  it("marks the current page with aria-current", async () => {
    signIn({ roles: ["receptionist"] });
    renderApp("/queue");
    await screen.findByRole("heading", { name: "Queue" });
    expect(within(rail()).getByRole("link", { name: "Queue" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(rail()).getByRole("link", { name: "Dashboard" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("sends a page outside the user's nav to their home", async () => {
    signIn({ roles: ["receptionist"] });
    const { router } = renderApp("/setup/doctors");
    await screen.findByRole("heading", { name: "Dashboard" });
    expect(router.state.location.pathname).toBe("/dashboard");
  });

  it("an owner who is not a doctor cannot open the doctor queue", async () => {
    signIn({ roles: ["owner"] });
    const { router } = renderApp("/my-queue");
    await screen.findByRole("heading", { name: "Setup summary" });
    expect(router.state.location.pathname).toBe("/setup");
  });

  it("a nav page that is not built yet shows the coming-soon message", async () => {
    signIn({ roles: ["receptionist"] });
    renderApp("/appointments");
    expect(await screen.findByText("Available in a later release.")).toBeInTheDocument();
  });

  it("the rail has Sign out and no language control; the user block links to Profile", async () => {
    signIn({ roles: ["receptionist"] });
    renderApp("/");
    await screen.findByRole("heading", { name: "Dashboard" });
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "हिन्दी" })).toBeNull();
    expect(screen.getByRole("link", { name: /Priya Nair/ })).toHaveAttribute("href", "/profile");
  });

  it("the doctor rail has Profile under Me", async () => {
    signIn({ roles: ["doctor"] });
    renderApp("/");
    await screen.findByRole("heading", { name: "Dashboard" });
    expect(within(rail()).getByRole("link", { name: "Profile and account" })).toHaveAttribute(
      "href",
      "/profile",
    );
  });

  it("Sign out (in the rail) ends the session and returns to login", async () => {
    signIn({ roles: ["receptionist"] });
    const { router } = renderApp("/profile");
    await screen.findByRole("heading", { name: "Priya Nair" });
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
    expect(supa.fake.auth.signOut).toHaveBeenCalled();
  });
});

describe("setup mode (owner of a clinic that is not active yet)", () => {
  const signInSetup = (
    profile: Parameters<typeof me>[0],
    status: "setup_incomplete" | "pending_activation" = "setup_incomplete",
  ) => {
    signIn(profile);
    GET.mockImplementation(async (path: string) =>
      path === "/v1/clinic/setup"
        ? ok({
            status,
            isComplete: status === "pending_activation",
            items: [
              { item: "clinic_profile", done: true },
              { item: "clinic_hours", done: status === "pending_activation" },
            ],
          })
        : ok(serve(path, profile)),
    );
  };

  it("an inactive clinic's owner gets the shell with only the setup links and a banner", async () => {
    signInSetup({ roles: ["owner"], access: "inactive" });
    const { router } = renderApp("/");
    await screen.findByRole("heading", { name: "Setup summary" });
    expect(router.state.location.pathname).toBe("/setup");
    expect(within(rail()).getAllByRole("link").map(label)).toEqual([
      "Setup summary",
      "Clinic profile",
      "Hours and holidays",
      "Contact and reminders",
      "Doctors",
      "Receptionists",
    ]);
    expect(
      await screen.findByText(/1 of 2 steps done — Next: Operating hours/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });

  it("tells the owner when only the activation is pending", async () => {
    signInSetup({ roles: ["owner"], access: "inactive" }, "pending_activation");
    renderApp("/setup");
    expect(await screen.findByText("Ready for activation")).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Contact support" })[0] as HTMLElement,
    ).toBeInTheDocument();
  });

  it("an owner who is also a doctor sees no doctor links until the clinic is active", async () => {
    signInSetup({ roles: ["owner", "doctor"], access: "inactive" });
    const { router } = renderApp("/my-queue");
    await screen.findByRole("heading", { name: "Setup summary" });
    expect(router.state.location.pathname).toBe("/setup");
    expect(within(rail()).queryByRole("link", { name: "My queue" })).toBeNull();
  });

  it("an active clinic shows no banner and does not ask for the setup status", async () => {
    signInSetup({ roles: ["owner"], access: "active" });
    renderApp("/setup");
    await screen.findByRole("heading", { name: "Setup summary" });
    expect(screen.queryByText(/steps done/)).toBeNull();
    expect(GET).not.toHaveBeenCalledWith("/v1/clinic/setup", expect.anything());
  });

  it.each([
    ["a doctor", { roles: ["doctor"], access: "inactive" }],
    ["a receptionist", { roles: ["receptionist"], access: "inactive" }],
    ["a suspended clinic's owner", { roles: ["owner"], access: "suspended" }],
  ] as const)("%s still sees the inactive page", async (_who, profile) => {
    signInSetup({ ...profile, roles: [...profile.roles] });
    const { router } = renderApp("/");
    const title =
      profile.access === "suspended" ? "Clinic access is suspended" : "Clinic access is paused";
    await screen.findByRole("heading", { name: title });
    expect(router.state.location.pathname).toBe("/inactive");
  });
});

describe("language", () => {
  it("the account's language wins when the profile loads", async () => {
    signIn({ roles: ["receptionist"], language: "hi" });
    renderApp("/");
    await waitFor(() => expect(document.documentElement.lang).toBe("hi"));
    expect(await screen.findByRole("heading", { name: "डैशबोर्ड" })).toBeInTheDocument();
  });

  it("the switcher saves to the account, then switches", async () => {
    signIn({ roles: ["receptionist"] });
    renderApp("/profile");
    await screen.findByRole("heading", { name: "Priya Nair" });
    PATCH.mockResolvedValue(ok(me({ roles: ["receptionist"], language: "hi" })));
    await userEvent.click(screen.getByRole("button", { name: "हिन्दी" }));
    await waitFor(() => expect(document.documentElement.lang).toBe("hi"));
    expect(PATCH).toHaveBeenCalledWith("/v1/me", { body: { preferredLanguage: "hi" } });
    expect(localStorage.getItem("oneswasth.lang")).toBe("hi");
  });

  it("a failed save leaves the language unchanged and says so", async () => {
    signIn({ roles: ["receptionist"] });
    renderApp("/profile");
    await screen.findByRole("heading", { name: "Priya Nair" });
    PATCH.mockResolvedValue(problem("internal_error", 500));
    await userEvent.click(screen.getByRole("button", { name: "हिन्दी" }));
    expect(
      await screen.findByText("Could not save your language. Please try again."),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en");
    expect(localStorage.getItem("oneswasth.lang")).toBe("en");
    expect(screen.getByRole("heading", { name: "Priya Nair" })).toBeInTheDocument();
  });
});

describe("profile", () => {
  it("shows the user's details: name and email editable, mobile read-only, Save off until a change", async () => {
    signIn({ roles: ["owner", "doctor"] });
    renderApp("/profile");
    expect(await screen.findByRole("heading", { name: "Priya Nair" })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Full name/)).toHaveValue("Priya Nair");
    expect(screen.getByText("Mobile number (read-only)")).toBeInTheDocument();
    expect(screen.getByText("+91 90000 00001")).toBeInTheDocument();
    expect(within(screen.getByRole("banner")).getByText(/Arogya Clinic/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("changes language from the toggle through PATCH", async () => {
    signIn({ roles: ["doctor"] });
    renderApp("/profile");
    await screen.findByRole("heading", { name: "Priya Nair" });
    PATCH.mockResolvedValue(ok(me({ roles: ["doctor"], language: "hi" })));
    await userEvent.click(screen.getByRole("button", { name: "हिन्दी" }));
    await waitFor(() => expect(document.documentElement.lang).toBe("hi"));
    expect(PATCH).toHaveBeenCalledTimes(1);
  });

  it("changes the password in place and confirms it", async () => {
    signIn({ roles: ["doctor"] });
    renderApp("/profile");
    await screen.findByRole("heading", { name: "Priya Nair" });
    const POST = vi.mocked(api.POST) as unknown as ReturnType<typeof vi.fn>;
    POST.mockResolvedValue({ response: new Response(null, { status: 204 }) });
    await userEvent.click(screen.getByRole("link", { name: "Password" }));
    await userEvent.type(await screen.findByLabelText("Current password"), "Old12345pw");
    await userEvent.type(screen.getByLabelText("New password"), "Newpass123");
    await userEvent.type(screen.getByLabelText("Confirm new password"), "Newpass123");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(
      await screen.findByText("Password changed. Other devices have been signed out."),
    ).toBeInTheDocument();
    expect(POST).toHaveBeenCalledWith("/v1/me/password", {
      body: { currentPassword: "Old12345pw", newPassword: "Newpass123" },
    });
    expect(supa.fake.auth.refreshSession).toHaveBeenCalledTimes(1);
  });
});

describe("idle sign-out in the app", () => {
  it("ends a session left over from yesterday before fetching anything", async () => {
    signIn({ roles: ["receptionist"] });
    localStorage.setItem("oneswasth.lastActivity", String(Date.now() - 20 * 60 * 60 * 1000));
    const { router } = renderApp("/");
    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
    expect(GET).not.toHaveBeenCalled();
    expect(supa.fake.auth.signOut).toHaveBeenCalled();
    expect(
      await screen.findByText("Your session expired. Please sign in again."),
    ).toBeInTheDocument();
  });

  it("keeps a recent session, and clears the activity record on sign-out", async () => {
    signIn({ roles: ["receptionist"] });
    localStorage.setItem("oneswasth.lastActivity", String(Date.now() - 60 * 60 * 1000));
    const { router } = renderApp("/");
    await screen.findByRole("heading", { name: "Dashboard" });
    expect(router.state.location.pathname).toBe("/dashboard");
    await userEvent.click(screen.getByRole("link", { name: /Priya Nair/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
    expect(localStorage.getItem("oneswasth.lastActivity")).toBeNull();
    expect(localStorage.getItem("oneswasth.lang")).toBe("en");
  });
});
