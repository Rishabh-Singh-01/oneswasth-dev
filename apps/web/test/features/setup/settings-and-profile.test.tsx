import type { UpdateMeRequest } from "@oneswasth/shared";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { initI18n, setLanguage } from "../../../src/i18n";
import { mockApi, problem } from "../../msw/http";
import { server } from "../../msw/server";
import { me } from "../auth/helpers";
import { CLINIC, DOCTOR_SUMMARY, HOURS, openAs, RECEPTIONIST } from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

const DOCTOR_USER = { roles: ["doctor" as const], access: "active" as const };

beforeAll(async () => {
  await initI18n("en");
});
beforeEach(async () => {
  await setLanguage("en");
  server.use(
    mockApi.get("/v1/me", () => me(DOCTOR_USER)),
    mockApi.get("/v1/clinic", () => CLINIC),
    mockApi.get("/v1/clinic/hours", () => HOURS),
    mockApi.get("/v1/clinic/date-exceptions", () => ({
      items: [
        { id: "00000000-0000-7000-8000-0000000000f1", date: "2026-12-25", kind: "closed" as const },
      ],
    })),
    mockApi.get("/v1/doctors", () => ({ items: [DOCTOR_SUMMARY] })),
    mockApi.get("/v1/receptionists", () => ({ items: [RECEPTIONIST] })),
  );
});

describe("/clinic-settings (view-only, doctor and receptionist)", () => {
  it("is in the doctor's rail, and shows the profile with a View-only badge and nothing to edit", async () => {
    openAs("/clinic-settings", DOCTOR_USER);
    expect(await screen.findByRole("heading", { name: "Clinic information" })).toBeInTheDocument();
    expect(screen.getByText("View only")).toBeInTheDocument();
    expect(await screen.findByText("12 MG Road")).toBeInTheDocument();
    expect(screen.getByText("+91 20123 45678")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save/i })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("tabs are links in the URL: hours and holidays, contact, staff", async () => {
    const { router } = openAs("/clinic-settings", DOCTOR_USER);
    await screen.findByText("12 MG Road");

    await userEvent.click(screen.getByRole("link", { name: "Hours & holidays" }));
    expect(await screen.findByText("Mon – Fri")).toBeInTheDocument();
    expect(screen.getAllByText("9:00 am – 6:00 pm")).toHaveLength(1);
    expect(screen.getByText("Sat – Sun").nextSibling).toHaveTextContent("Closed");
    expect(await screen.findByText("25 Dec 2026 (Fri)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a day" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Cancel/ })).toBeNull();
    expect(router.state.location.search).toBe("?tab=hours");

    await userEvent.click(screen.getByRole("link", { name: "Contact" }));
    expect(await screen.findByText("+91 20123 45679")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open in maps" })).toHaveAttribute(
      "href",
      "https://maps.app.goo.gl/abc123",
    );
    expect(screen.getByText("SMS")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("link", { name: "Staff" }));
    const doctor = (await screen.findByText("Dr Asha Rao")).parentElement
      ?.parentElement as HTMLElement;
    expect(within(doctor).queryByRole("link")).toBeNull();
    expect(within(doctor).getByText("Active")).toBeInTheDocument();
    const person = (await screen.findByText("Meera Joshi")).parentElement
      ?.parentElement as HTMLElement;
    expect(within(person).queryByRole("button")).toBeNull();
    expect(within(person).getByText("Receptionist")).toBeInTheDocument();
  });

  it("an unknown tab in the URL shows the profile", async () => {
    openAs("/clinic-settings?tab=nope", DOCTOR_USER);
    expect(await screen.findByText("12 MG Road")).toBeInTheDocument();
  });

  it("a receptionist reaches it from the rail", async () => {
    server.use(mockApi.get("/v1/me", () => me({ roles: ["receptionist"], access: "active" })));
    openAs("/dashboard", { roles: ["receptionist"] });
    await userEvent.click(await screen.findByRole("link", { name: "Clinic Info" }));
    expect(await screen.findByText("View only")).toBeInTheDocument();
  });
});

describe("/profile edits", () => {
  it("saves a changed name and email only, and the rail shows the new name at once", async () => {
    let body: UpdateMeRequest | undefined;
    server.use(
      mockApi.patch("/v1/me", ({ body: b }) => {
        body = b;
        return {
          ...me(DOCTOR_USER),
          user: { ...me(DOCTOR_USER).user, fullName: "Priya N. Nair", email: "priya@example.com" },
        };
      }),
    );
    openAs("/profile", DOCTOR_USER);
    const name = await screen.findByLabelText(/^Full name/);
    await userEvent.clear(name);
    await userEvent.type(name, "Priya N. Nair");
    await userEvent.type(screen.getByLabelText(/^Email/), "priya@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(body).toEqual({ fullName: "Priya N. Nair", email: "priya@example.com" }),
    );
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    // the rail's user block shows the answer of the save, without a refetch
    expect(screen.getAllByText("Priya N. Nair").length).toBeGreaterThan(0);
  });

  it("an empty name or a bad email is a field error and nothing is sent", async () => {
    const patch = vi.fn();
    server.use(
      mockApi.patch("/v1/me", () => {
        patch();
        return me(DOCTOR_USER);
      }),
    );
    openAs("/profile", DOCTOR_USER);
    const name = await screen.findByLabelText(/^Full name/);
    await userEvent.clear(name);
    await userEvent.type(screen.getByLabelText(/^Email/), "not-an-email");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Enter your name.")).toBeInTheDocument();
    expect(
      screen.getByText("Enter a valid email address, e.g. name@example.com."),
    ).toBeInTheDocument();
    expect(patch).not.toHaveBeenCalled();
  });

  it("a failed save shows the problem and keeps what was typed", async () => {
    server.use(mockApi.patch("/v1/me", () => problem("rate_limited", 429)));
    openAs("/profile", DOCTOR_USER);
    const name = await screen.findByLabelText(/^Full name/);
    await userEvent.type(name, " Jr");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(name).toHaveValue("Priya Nair Jr");
  });
});
