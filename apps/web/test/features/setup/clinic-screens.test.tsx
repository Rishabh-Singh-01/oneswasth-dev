import type { ClinicResponse, UpdateClinicRequest } from "@oneswasth/shared";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { initI18n, setLanguage } from "../../../src/i18n";
import { mockApi, problem } from "../../msw/http";
import { server } from "../../msw/server";
import { me } from "../auth/helpers";
import { CLINIC, HOURS, openAs, SETUP } from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

const PROFILE = { roles: ["owner" as const], access: "inactive" as const };

/** The endpoints every owner screen reads: who I am, the checklist (banner), the clinic. */
const serveBase = (clinic: () => ClinicResponse = () => CLINIC) =>
  server.use(
    mockApi.get("/v1/me", () => me(PROFILE)),
    mockApi.get("/v1/clinic/setup", () => SETUP),
    mockApi.get("/v1/clinic", () => clinic()),
    mockApi.get("/v1/clinic/hours", () => HOURS),
  );

beforeAll(async () => {
  await initI18n("en");
});
beforeEach(async () => {
  await setLanguage("en");
  serveBase();
});

describe("/setup (summary)", () => {
  it("lists the five items, links the unfinished ones, and explains the boundary", async () => {
    openAs("/setup");
    expect(
      await screen.findByText("3 of 5 steps done — Next: Operating hours & holidays"),
    ).toBeInTheDocument();
    expect(screen.getByText("1. Clinic profile")).toBeInTheDocument();
    expect(screen.getByText("4. At least one doctor with a weekly schedule")).toBeInTheDocument();
    expect(screen.getAllByText("Done")).toHaveLength(4);
    expect(screen.getAllByText("To do")).toHaveLength(2);
    expect(screen.getByText("Optional")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "3");
    const links = screen.getAllByRole("link", { name: "Open" }).map((a) => a.getAttribute("href"));
    expect(links).toEqual([
      "/setup/profile",
      "/setup/contact",
      "/setup/hours",
      "/setup/doctors",
      "/setup/receptionists",
    ]);
    expect(screen.getByText(/Only OneSwasth support can activate/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue setup" })).toHaveAttribute(
      "href",
      "/setup/hours",
    );
  });

  it("shows the problem and Retry when the checklist cannot load", async () => {
    server.use(mockApi.get("/v1/clinic/setup", () => problem("internal_error", 500)));
    openAs("/setup");
    const retry = await screen.findAllByRole("button", { name: "Retry" });
    expect(retry.length).toBeGreaterThan(0);
  });
});

describe("/setup/profile", () => {
  it("starts with the saved values and Save off; saves only what changed, with the phone as E.164", async () => {
    let body: UpdateClinicRequest | undefined;
    server.use(
      mockApi.patch("/v1/clinic", ({ body: b }) => {
        body = b;
        return { ...CLINIC, city: "Mumbai", version: 4 };
      }),
    );
    openAs("/setup/profile");
    const city = await screen.findByLabelText(/^City/);
    expect(city).toHaveValue("Pune");
    expect(screen.getByLabelText(/^Main phone/)).toHaveValue("+91 20123 45678");
    const save = screen.getByRole("button", { name: "Save changes" });
    expect(save).toBeDisabled();

    await userEvent.clear(city);
    await userEvent.type(city, "Mumbai");
    const phone = screen.getByLabelText(/^Main phone/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "022 9999 8888");
    await userEvent.click(save);

    await waitFor(() =>
      expect(body).toEqual({
        expectedVersion: 3,
        city: "Mumbai",
        primaryPhoneE164: "+912299998888",
      }),
    );
  });

  it("an invalid phone is a field error and nothing is sent", async () => {
    const patch = vi.fn();
    server.use(
      mockApi.patch("/v1/clinic", () => {
        patch();
        return CLINIC;
      }),
    );
    openAs("/setup/profile");
    const phone = await screen.findByLabelText(/^Main phone/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "12345");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(
      await screen.findByText(
        "Enter a valid Indian phone number, e.g. 020 1234 5678 or 98765 43210.",
      ),
    ).toBeInTheDocument();
    expect(patch).not.toHaveBeenCalled();
  });

  it("someone saved first: says so, and Reload brings in their version", async () => {
    let current = CLINIC;
    server.use(
      mockApi.get("/v1/clinic", () => current),
      mockApi.patch("/v1/clinic", () => problem("stale_version", 409)),
    );
    openAs("/setup/profile");
    const city = await screen.findByLabelText(/^City/);
    await userEvent.type(city, "x");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText(/changed by someone else/)).toBeInTheDocument();

    current = { ...CLINIC, city: "Nashik", version: 9 };
    await userEvent.click(screen.getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(screen.getByLabelText(/^City/)).toHaveValue("Nashik"));
  });
});

describe("/setup/contact", () => {
  it("saves the reminder channel and a normalised WhatsApp number", async () => {
    let body: unknown;
    server.use(
      mockApi.patch("/v1/clinic/settings", ({ body: b }) => {
        body = b;
        return CLINIC;
      }),
    );
    openAs("/setup/contact");
    const whatsapp = await screen.findByLabelText(/^WhatsApp number/);
    await userEvent.type(whatsapp, "98765 43210");
    await userEvent.click(screen.getByRole("radio", { name: /^WhatsApp/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(body).toEqual({
        expectedVersion: 2,
        whatsappNumberE164: "+919876543210",
        defaultReminderChannel: "whatsapp",
      }),
    );
  });
});

describe("/setup/hours", () => {
  const holidays = (items: object[]) =>
    server.use(mockApi.get("/v1/clinic/date-exceptions", () => ({ items }) as never));

  it("shows the week, saves a changed week, and flags an overlap before sending", async () => {
    holidays([]);
    let body: unknown;
    server.use(
      mockApi.patch("/v1/clinic/hours", ({ body: b }) => {
        body = b;
        return { ...HOURS, hoursVersion: 5 };
      }),
    );
    openAs("/setup/hours");
    const saturday = await screen.findByRole("checkbox", { name: "Saturday: Open" });
    expect(saturday).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Monday: Open" })).toBeChecked();

    // overlap on Monday: open its blocks, add a second one starting inside the first
    const monday = screen.getByRole("checkbox", { name: "Monday: Open" }).closest("label")
      ?.parentElement as HTMLElement;
    await userEvent.click(within(monday).getByRole("button", { name: "Edit blocks" }));
    await userEvent.click(within(monday).getByRole("button", { name: /^Add block/ }));
    await userEvent.selectOptions(screen.getByLabelText("Monday, block 2: opens"), "17:00");
    await userEvent.click(screen.getByRole("button", { name: "Save weekly hours" }));
    expect(
      await screen.findByText("Time blocks on the same day can't overlap."),
    ).toBeInTheDocument();
    expect(body).toBeUndefined();

    // fix it: move the second block after the first, and open Saturday as well
    await userEvent.selectOptions(screen.getByLabelText("Monday, block 2: opens"), "18:00");
    await userEvent.selectOptions(screen.getByLabelText("Monday, block 2: closes"), "20:00");
    await userEvent.click(saturday);
    await userEvent.click(screen.getByRole("button", { name: "Save weekly hours" }));
    await waitFor(() => expect(body).toBeDefined());
    const sent = body as { expectedVersion: number; weekly: { weekday: number }[] };
    expect(sent.expectedVersion).toBe(4);
    expect(sent.weekly).toHaveLength(7);
    expect(sent.weekly.filter((b) => b.weekday === 1)).toEqual([
      { weekday: 1, opensAt: "09:00", closesAt: "18:00" },
      { weekday: 1, opensAt: "18:00", closesAt: "20:00" },
    ]);
  });

  it("holidays: empty state, then add a closed day with a client id, then cancel it after a confirm", async () => {
    const items: { id: string; date: string; kind: "closed"; note?: string }[] = [];
    let created: { id?: string; date?: string; opensAt?: string } | undefined;
    server.use(
      mockApi.get("/v1/clinic/date-exceptions", () => ({ items }) as never),
      mockApi.post("/v1/clinic/date-exceptions", ({ body }) => {
        created = body as never;
        items.push({
          id: body.id,
          date: body.date,
          kind: "closed",
          ...(body.note ? { note: body.note } : {}),
        });
        return items[0] as never;
      }),
      mockApi.post("/v1/clinic/date-exceptions/{exceptionId}/cancel", () => {
        items.length = 0;
        return {} as never;
      }),
    );
    openAs("/setup/hours");
    expect(await screen.findByText("No holidays or special days coming up")).toBeInTheDocument();

    await userEvent.click(screen.getAllByRole("button", { name: "Add a day" })[0] as HTMLElement);
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add day" }));
    expect(await within(dialog).findByText("Enter a valid date.")).toBeInTheDocument();
    expect(created).toBeUndefined();

    await userEvent.type(within(dialog).getByLabelText(/^Date/), "2026-12-25");
    await userEvent.type(within(dialog).getByLabelText(/^Reason/), "Christmas");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add day" }));
    expect(await screen.findByText("25 Dec 2026 (Fri)")).toBeInTheDocument();
    expect(created).toMatchObject({ date: "2026-12-25" });
    expect(created?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
    expect(created?.opensAt).toBeUndefined();

    await userEvent.click(screen.getByRole("button", { name: /^Cancel 25 Dec 2026/ }));
    const confirm = await screen.findByRole("dialog");
    expect(
      within(confirm).getByText(
        /25 Dec 2026 \(Fri\) will revert to your regular Friday operating hours/,
      ),
    ).toBeInTheDocument();
    await userEvent.click(within(confirm).getByRole("button", { name: "Yes, cancel holiday" }));
    expect(await screen.findByText("No holidays or special days coming up")).toBeInTheDocument();
  });

  it("a day that is already added shows the problem in the dialog", async () => {
    server.use(
      mockApi.get("/v1/clinic/date-exceptions", () => ({ items: [] }) as never),
      mockApi.post("/v1/clinic/date-exceptions", () => problem("date_exception_exists", 409)),
    );
    openAs("/setup/hours");
    await userEvent.click(
      (await screen.findAllByRole("button", { name: "Add a day" }))[0] as HTMLElement,
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/^Date/), "2026-12-25");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add day" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
  });
});

describe("saving feedback", () => {
  it("the Save button shows it is busy and cannot be pressed twice while the request runs", async () => {
    let calls = 0;
    let current = CLINIC;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      mockApi.patch("/v1/clinic", async () => {
        calls += 1;
        await gate;
        current = { ...CLINIC, city: "Mumbai", version: 4 };
        return current;
      }),
      mockApi.get("/v1/clinic", () => current),
    );
    openAs("/setup/profile");
    const city = await screen.findByLabelText(/^City/);
    await userEvent.clear(city);
    await userEvent.type(city, "Mumbai");
    const save = screen.getByRole("button", { name: "Save changes" });
    await userEvent.click(save);

    const busy = await screen.findByRole("button", { name: "Saving…" });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute("aria-busy", "true");
    await userEvent.click(busy);
    await userEvent.click(busy);
    release();
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(calls).toBe(1);
  });

  it("a failed save says so at the top of the form, and the message goes away when you edit", async () => {
    server.use(mockApi.patch("/v1/clinic", () => problem("internal_error", 500)));
    openAs("/setup/profile");
    const city = await screen.findByLabelText(/^City/);
    await userEvent.type(city, "x");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    const form = city.closest("form") as HTMLElement;
    expect(await within(form).findByRole("alert")).toHaveTextContent("Something went wrong");
    await userEvent.type(city, "y");
    await waitFor(() => expect(within(form).queryByRole("alert")).toBeNull());
  });
});

describe("/setup/contact location link", () => {
  it("saves a map link, and says what is wrong with a link that is not one", async () => {
    let body: unknown;
    server.use(
      mockApi.patch("/v1/clinic/settings", ({ body: b }) => {
        body = b;
        return CLINIC;
      }),
    );
    openAs("/setup/contact");
    const link = await screen.findByLabelText(/^Google Maps/);
    await userEvent.clear(link);
    await userEvent.type(link, "maps.google.com/xyz");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(
      await screen.findByText("Enter the full link, starting with https://"),
    ).toBeInTheDocument();
    expect(body).toBeUndefined();

    await userEvent.clear(link);
    await userEvent.type(link, "https://maps.app.goo.gl/new456");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(body).toEqual({ expectedVersion: 2, locationUrl: "https://maps.app.goo.gl/new456" }),
    );
  });

  it("a bad reception phone gets a message that names the fix", async () => {
    openAs("/setup/contact");
    await userEvent.type(await screen.findByLabelText(/^Reception phone/), "not a number");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(
      await screen.findByText(
        "Enter a valid Indian phone number, e.g. 020 1234 5678 or 98765 43210.",
      ),
    ).toBeInTheDocument();
  });
});
