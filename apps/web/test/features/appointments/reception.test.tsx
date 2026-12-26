import type { Appointment, AppointmentDayResponse, QueueBoard } from "@oneswasth/shared";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openAs, startInEnglish } from "../../app";
import { mockApi, problem } from "../../msw/http";
import { server } from "../../msw/server";
import { CLOSURE, RECEPTION, visit } from "../queue/helpers";
import { ANITA, appointment, at, day, PRAKASH, quietBoard, SNEHAL } from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

let current: AppointmentDayResponse;
let queues: QueueBoard;
let attention: Appointment[];
let asked: (string | null)[];
let sent: { path: string; body: unknown }[];

/** Saves `next` over the appointment and answers with it, as the API does. */
const saves = (path: string, next: (a: Appointment) => Partial<Appointment>) =>
  mockApi.post(path as "/v1/appointments/{appointmentId}/keep", ({ body, request }) => {
    const id = request.url.split("/").at(-2);
    const before = [...current.items, ...attention].find((a) => a.id === id);
    if (!before) {
      return problem("not_found", 404);
    }
    sent.push({ path, body });
    const after = { ...before, ...next(before), version: before.version + 1 };
    current = { ...current, items: current.items.map((a) => (a.id === id ? after : a)) };
    attention = attention.filter((a) => a.id !== id || after.attentionReason);
    return after;
  });

startInEnglish();
beforeEach(() => {
  current = day([PRAKASH, ANITA, SNEHAL]);
  queues = quietBoard();
  attention = [];
  asked = [];
  sent = [];
  server.use(
    mockApi.get("/v1/queues/today", () => queues),
    mockApi.get("/v1/appointments", ({ request }) => {
      const date = new URL(request.url).searchParams.get("date");
      asked.push(date);
      return date ? { ...day([]), date } : current;
    }),
    mockApi.get("/v1/appointments/attention", () => ({
      items: attention,
      clinicDate: current.clinicDate,
      serverTime: current.serverTime,
    })),
    saves("/v1/appointments/{appointmentId}/arrive", () => ({
      status: "arrived",
      arrivedAt: at("10:30"),
      visit: { id: visit(9, "").id, status: "registered", version: 1 },
    })),
    saves("/v1/appointments/{appointmentId}/no-show", () => ({ status: "no_show" })),
    saves("/v1/appointments/{appointmentId}/cancel", (a) => ({
      status: "cancelled",
      cancelledFrom: a.status,
      attentionReason: undefined,
    })),
    saves("/v1/appointments/{appointmentId}/keep", () => ({ attentionReason: undefined })),
    saves("/v1/appointments/{appointmentId}/correct", () => ({ status: "scheduled" })),
  );
});

const row = async (name: string) => {
  const cell = await screen.findByRole("link", { name });
  return within(cell.closest("tr") as HTMLElement);
};
const click = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("button", { name }));
const menu = async (name: string) => {
  await click(`More actions: ${name}`);
  return within(await screen.findByRole("menu"));
};
const tab = (name: RegExp) => screen.findByRole("link", { name });

describe("the day", () => {
  it("lists what is still expected, with counts per tab", async () => {
    openAs("/appointments", RECEPTION);
    const snehal = await row("Snehal Joshi");
    expect(snehal.getByText("11:15 am")).toBeInTheDocument();
    expect(snehal.getByText("Migraine follow-up")).toBeInTheDocument();
    expect(snehal.getByText("Scheduled")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Anita Patwardhan" })).toBeNull();
    expect(await tab(/^Scheduled/)).toHaveTextContent("2");
    expect(await tab(/^Arrived/)).toHaveTextContent("1");
  });

  it("shows who arrived when, and an empty tab says so", async () => {
    openAs("/appointments", RECEPTION);
    await userEvent.click(await tab(/^Arrived/));
    expect((await row("Anita Patwardhan")).getByText("Arrived · 10:09 am")).toBeInTheDocument();
    await userEvent.click(await tab(/^Completed/));
    expect(await screen.findByText("Nothing here for this filter")).toBeInTheDocument();
  });

  it("names the day, and a click on it opens the calendar", async () => {
    const showPicker = vi.fn();
    HTMLInputElement.prototype.showPicker = showPicker;
    openAs("/appointments", RECEPTION);
    await click("Today · Fri 25 Dec 2026. Choose a day");
    expect(showPicker).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Today" })).toBeNull();
    await click("Next day");
    await screen.findByRole("button", { name: "Sat 26 Dec 2026. Choose a day" });
  });

  it("keeps the day, the doctor and the tab in the URL", async () => {
    const { router } = openAs("/appointments", RECEPTION);
    await userEvent.selectOptions(await screen.findByLabelText("Doctor"), PRAKASH.doctorId);
    expect(screen.queryByRole("link", { name: "Snehal Joshi" })).toBeNull();
    await click("Next day");
    await waitFor(() => expect(asked).toContain("2026-12-26"));
    const search = new URLSearchParams(router.state.location.search);
    expect(search.get("date")).toBe("2026-12-26");
    expect(search.get("doctor")).toBe(PRAKASH.doctorId);
    await click("Today");
    await row("Prakash Gokhale");
    expect(new URLSearchParams(router.state.location.search).has("date")).toBe(false);
  });

  it("offers no-show only once the time has come, and no arrival on another day", async () => {
    openAs("/appointments", RECEPTION);
    expect((await menu("Snehal Joshi")).queryByText("Mark no-show")).toBeNull();
    await userEvent.keyboard("{Escape}");
    expect((await menu("Prakash Gokhale")).getByText("Mark no-show")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    current = day([appointment(5, "Asha More", { clinicDate: "2026-12-26" })]);
    openAs("/appointments", RECEPTION);
    await row("Asha More");
    expect(screen.queryByRole("button", { name: "Confirm arrival: Asha More" })).toBeNull();
  });
});

describe("arrival", () => {
  it("confirms in one click, says it is not in a queue, and can be undone", async () => {
    openAs("/appointments", RECEPTION);
    await click("Confirm arrival: Snehal Joshi");
    expect(await screen.findByText("Snehal Joshi has arrived. Not in a queue yet")).toBeVisible();
    expect(sent[0]?.body).toEqual({ expectedVersion: 1, visitId: expect.any(String) });
    const notice = (await screen.findByText("Snehal Joshi has arrived")).closest("div");
    expect(notice).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add to queue: Snehal Joshi" })).toBeEnabled();
    await click("Undo");
    expect(await screen.findByText("Snehal Joshi is scheduled again")).toBeInTheDocument();
    expect(sent[1]?.body).toEqual({ expectedVersion: 2, to: "scheduled" });
  });

  it("asks how a visit left open on an earlier day ended", async () => {
    const earlier = visit(5, "Snehal Joshi", {
      clinicDate: "2026-12-24",
      version: 4,
      patient: SNEHAL.patient,
    });
    queues = quietBoard({ earlier: [earlier] });
    openAs("/appointments", RECEPTION);
    await click("Confirm arrival: Snehal Joshi");
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.click(dialog.getByRole("button", { name: "Confirm arrival" }));
    expect(dialog.getByRole("alert")).toHaveTextContent("Say how the earlier visit ended.");
    expect(sent).toEqual([]);
    await userEvent.click(dialog.getByRole("radio", { name: /^Completed/ }));
    await userEvent.click(dialog.getByRole("button", { name: "Confirm arrival" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent[0]?.body).toMatchObject({
      resolveEarlier: { visitId: earlier.id, expectedVersion: 4, to: "completed" },
    });
  });

  it("is refused on a closed day, with the reason and the way to reopen it", async () => {
    queues = quietBoard({ closure: CLOSURE });
    server.use(
      mockApi.post("/v1/appointments/{appointmentId}/arrive", () =>
        problem("clinic_day_closed", 409),
      ),
    );
    openAs("/appointments", RECEPTION);
    expect(await screen.findByRole("button", { name: "Reopen day" })).toBeInTheDocument();
    await click("Confirm arrival: Snehal Joshi");
    expect(
      await screen.findByText("The clinic day is closed. Reopen it to add patients."),
    ).toBeInTheDocument();
    expect((await row("Snehal Joshi")).getByText("Scheduled")).toBeInTheDocument();
  });

  it.each([
    ["stale_version", "This record was changed by someone else. Refresh and try again."],
    ["duplicate_active_visit", "This patient already has an active visit."],
    ["invalid_transition", "That action isn't allowed in the current state."],
  ] as const)("says why on %s, and reads the day again", async (code, message) => {
    server.use(mockApi.post("/v1/appointments/{appointmentId}/arrive", () => problem(code, 409)));
    openAs("/appointments", RECEPTION);
    await row("Snehal Joshi");
    const before = asked.length;
    await click("Confirm arrival: Snehal Joshi");
    expect(await screen.findByText(message)).toBeInTheDocument();
    await waitFor(() => expect(asked.length).toBeGreaterThan(before));
  });
});

describe("no-show and cancel", () => {
  it("marks a no-show with Undo", async () => {
    openAs("/appointments", RECEPTION);
    await userEvent.click((await menu("Prakash Gokhale")).getByText("Mark no-show"));
    expect(await screen.findByText("Prakash Gokhale marked as no-show")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument();
    await userEvent.click(await tab(/^Cancelled and no-show/));
    expect((await row("Prakash Gokhale")).getByText("No-show")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rebook: Prakash Gokhale" })).toBeEnabled();
  });

  it("asks before it cancels, and sends the reason", async () => {
    openAs("/appointments", RECEPTION);
    await userEvent.click((await menu("Snehal Joshi")).getByText("Cancel appointment"));
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.type(dialog.getByLabelText(/^Reason/), "Called to cancel");
    await userEvent.click(dialog.getByRole("button", { name: "Cancel appointment" }));
    expect(await screen.findByText("Appointment of Snehal Joshi cancelled")).toBeInTheDocument();
    expect(sent[0]?.body).toEqual({ expectedVersion: 1, reason: "Called to cancel" });
  });

  it("says at which place in the queue someone waits", async () => {
    const mine = visit(1, "Anita Patwardhan", { status: "waiting" });
    const waiting = { ...ANITA, visit: { id: mine.id, status: "waiting" as const, version: 2 } };
    current = day([waiting]);
    const [first, ...others] = quietBoard().doctors;
    queues = quietBoard({
      doctors: [
        { ...(first as QueueBoard["doctors"][number]), waiting: [visit(2, "Asha More"), mine] },
        ...others,
      ],
    });
    openAs("/appointments?tab=arrived", RECEPTION);
    expect((await row("Anita Patwardhan")).getByText("In queue · #2")).toBeInTheDocument();
  });

  it("does not offer to cancel someone who is in a queue", async () => {
    const waiting = { ...ANITA, visit: { id: visit(1, "").id, status: "waiting", version: 2 } };
    current = day([waiting as Appointment]);
    openAs("/appointments?tab=arrived", RECEPTION);
    expect((await row("Anita Patwardhan")).getByText("Waiting")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "More actions: Anita Patwardhan" })).toBeNull();
  });
});

describe("needs attention", () => {
  const flagged = { ...SNEHAL, attentionReason: "doctor_on_leave" as const };

  it("leads from the day to the list of every day, and keeps one", async () => {
    const nextWeek = appointment(6, "Asha More", {
      clinicDate: "2027-01-02",
      startsAt: at("09:00", "2027-01-02"),
      attentionReason: "clinic_closed",
    });
    attention = [flagged, nextWeek];
    current = day([flagged], { attentionCount: 2 });
    openAs("/appointments", RECEPTION);
    expect(await screen.findByText("2 appointments need attention")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Review" }));
    expect((await row("Asha More")).getByText("Clinic closed")).toBeInTheDocument();
    expect((await row("Asha More")).getByText("Sat 2 Jan 2027 · 9:00 am")).toBeInTheDocument();
    expect(screen.queryByLabelText("Doctor")).toBeNull();
    await click("Keep: Snehal Joshi");
    expect(await screen.findByText("Appointment of Snehal Joshi kept")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("link", { name: "Snehal Joshi" })).toBeNull());
  });

  it("names the only one in the notice", async () => {
    attention = [flagged];
    current = day([flagged], { attentionCount: 1 });
    openAs("/appointments", RECEPTION);
    expect(
      await screen.findByText(
        "Snehal Joshi, Today · 11:15 am with Dr. Rajesh Kulkarni: Doctor on leave. Nothing was cancelled.",
      ),
    ).toBeInTheDocument();
  });

  it("names an appointment nobody closed on its day; it cannot be kept", async () => {
    attention = [appointment(7, "Vijay Rane", { clinicDate: "2026-12-23", startsAt: at("09:00") })];
    openAs("/appointments?tab=attention", RECEPTION);
    expect((await row("Vijay Rane")).getByText("Not closed on its day")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Keep: Vijay Rane" })).toBeNull();
    expect((await menu("Vijay Rane")).getByText("Mark no-show")).toBeInTheDocument();
  });

  it("says so when nothing does", async () => {
    openAs("/appointments?tab=attention", RECEPTION);
    expect(await screen.findByText("Nothing needs attention")).toBeInTheDocument();
  });
});

describe("offline and live", () => {
  it("offers nothing that saves without a network", async () => {
    openAs("/appointments", RECEPTION);
    await row("Snehal Joshi");
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event("offline")));
    expect(await screen.findByText("No internet connection")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm arrival: Snehal Joshi" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "New appointment" })).toBeDisabled();
    online.mockRestore();
    act(() => void window.dispatchEvent(new Event("online")));
  });

  it("shows a colleague's booking after a live signal", async () => {
    const { supabase } = openAs("/appointments", RECEPTION);
    await row("Snehal Joshi");
    current = day([...current.items, appointment(8, "Asha More")]);
    act(() => supabase.live.signal?.());
    expect(await row("Asha More")).toBeDefined();
  });

  it("offers a retry when the day cannot be read", async () => {
    server.use(mockApi.get("/v1/appointments", () => problem("internal_error", 500)));
    openAs("/appointments", RECEPTION);
    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
