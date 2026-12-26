import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSession, me, type Profile, renderApp, startInEnglish } from "../app";
import { CLINIC, HOURS } from "../features/setup/helpers";
import { mockApi, noContent, problem } from "../msw/http";
import { server } from "../msw/server";

vi.mock("../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

type Sent = { method: string; path: string; body: unknown };
/** Every request the app sent, answered or not. */
let requests: Sent[];
const record = async ({ request }: { request: Request }) => {
  const sentBody = request.clone();
  const entry: Sent = {
    method: request.method,
    path: new URL(request.url).pathname,
    body: undefined,
  };
  requests.push(entry);
  entry.body = await sentBody.json().catch(() => undefined);
};
const sent = (method: string) => requests.filter((r) => r.method === method);

let supa: ReturnType<typeof fakeSession>;
const signIn = (profile: Profile) => {
  supa = fakeSession();
  server.use(
    mockApi.get("/v1/me", () => me(profile)),
    mockApi.get("/v1/clinic/setup", {
      status: "setup_incomplete",
      isComplete: false,
      items: [],
    }),
    mockApi.get("/v1/clinic", () => CLINIC),
    mockApi.get("/v1/clinic/hours", () => HOURS),
    mockApi.get("/v1/clinic/date-exceptions", () => ({ items: [] })),
    mockApi.get("/v1/doctors", () => ({ items: [] })),
    mockApi.get("/v1/receptionists", () => ({ items: [] })),
  );
};
/** The visible label of a rail link (its icon ligature is a separate, hidden span). */
const label = (a: HTMLElement) => a.lastChild?.textContent;
const rail = () => screen.getAllByRole("navigation", { name: "Main navigation" })[0] as HTMLElement;

// Before the language is set, which is stored there too.
beforeEach(() => localStorage.clear());
startInEnglish();
beforeEach(() => {
  requests = [];
  server.events.on("request:start", record);
});
afterEach(() => server.events.removeListener("request:start", record));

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
    // The rail is drawn after the URL changes, so wait for the link and not only for the path.
    expect(await within(rail()).findByRole("link", { name: "Clinic profile" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/setup");
    expect(within(rail()).queryByRole("link", { name: "My queue" })).toBeNull();
    expect(within(rail()).getByText("Setup")).toBeInTheDocument();

    await userEvent.click(within(rail()).getByRole("link", { name: "My doctor workspace" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard"));
  });

  it("marks the current page with aria-current", async () => {
    signIn({ roles: ["receptionist"] });
    renderApp("/queue");
    await screen.findByRole("heading", { name: "Live queue" });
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

  it("the rail counts the follow-ups that are due, and shows no zero", async () => {
    server.use(mockApi.get("/v1/follow-ups/count", { due: 4 }));
    signIn({ roles: ["receptionist"] });
    renderApp("/");
    const link = await within(await screen.findByRole("navigation")).findByRole("link", {
      name: /Follow-ups\s*4/,
    });
    expect(link).toHaveAttribute("href", "/follow-ups");
    expect(within(rail()).getByRole("link", { name: /Queue$/ })).toBeInTheDocument();
  });

  it("a nav page that is not built yet shows the coming-soon message", async () => {
    signIn({ roles: ["receptionist"] });
    renderApp("/dashboard");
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
    profile: Profile,
    status: "setup_incomplete" | "pending_activation" = "setup_incomplete",
  ) => {
    signIn(profile);
    server.use(
      mockApi.get("/v1/clinic/setup", {
        status,
        isComplete: status === "pending_activation",
        items: [
          { item: "clinic_profile", done: true },
          { item: "clinic_hours", done: status === "pending_activation" },
        ],
      }),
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
    const { router } = renderApp("/setup");
    await screen.findByRole("heading", { name: "Setup summary" });
    expect(screen.queryByText(/steps done/)).toBeNull();

    // The summary page reads the status for its own checklist, so a fresh app on another page.
    cleanup();
    router.dispose();
    requests = [];
    renderApp("/profile");
    await screen.findByRole("heading", { name: "Priya Nair" });
    expect(sent("GET").map((r) => r.path)).not.toContain("/v1/clinic/setup");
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
    server.use(mockApi.patch("/v1/me", () => me({ roles: ["receptionist"], language: "hi" })));
    await userEvent.click(screen.getByRole("button", { name: "हिन्दी" }));
    await waitFor(() => expect(document.documentElement.lang).toBe("hi"));
    expect(sent("PATCH")).toContainEqual({
      method: "PATCH",
      path: "/v1/me",
      body: { preferredLanguage: "hi" },
    });
    expect(localStorage.getItem("oneswasth.lang")).toBe("hi");
  });

  it("a failed save leaves the language unchanged and says so", async () => {
    signIn({ roles: ["receptionist"] });
    renderApp("/profile");
    await screen.findByRole("heading", { name: "Priya Nair" });
    server.use(mockApi.patch("/v1/me", () => problem("internal_error", 500)));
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
    server.use(mockApi.patch("/v1/me", () => me({ roles: ["doctor"], language: "hi" })));
    await userEvent.click(screen.getByRole("button", { name: "हिन्दी" }));
    await waitFor(() => expect(document.documentElement.lang).toBe("hi"));
    expect(sent("PATCH")).toHaveLength(1);
  });

  it("changes the password in place and confirms it", async () => {
    signIn({ roles: ["doctor"] });
    renderApp("/profile");
    await screen.findByRole("heading", { name: "Priya Nair" });
    server.use(mockApi.post("/v1/me/password", () => noContent()));
    await userEvent.click(screen.getByRole("link", { name: "Password" }));
    await userEvent.type(await screen.findByLabelText("Current password"), "Old12345pw");
    await userEvent.type(screen.getByLabelText("New password"), "Newpass123");
    await userEvent.type(screen.getByLabelText("Confirm new password"), "Newpass123");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(
      await screen.findByText("Password changed. Other devices have been signed out."),
    ).toBeInTheDocument();
    expect(sent("POST")).toContainEqual({
      method: "POST",
      path: "/v1/me/password",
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
    expect(requests).toEqual([]);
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
