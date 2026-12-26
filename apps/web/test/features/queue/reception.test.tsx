import type { QueueBoard } from "@oneswasth/shared";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openAs, startInEnglish } from "../../app";
import { mockApi, problem } from "../../msw/http";
import { server } from "../../msw/server";
import {
  ANJALI,
  board,
  CLOSURE,
  doctor,
  expected,
  KAVITA,
  KULKARNI,
  MEERA,
  MOHAN,
  RECEPTION,
  SUNITA,
  visit,
} from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

/** What the API would answer now. A command changes it, like the real one. */
let current: QueueBoard;
let sent: { path: string; body: unknown }[];

startInEnglish();
beforeEach(() => {
  current = board();
  sent = [];
  server.use(mockApi.get("/v1/queues/today", () => current));
});

const COMMANDS = {
  start: "/v1/visits/{visitId}/start-consulting",
  complete: "/v1/visits/{visitId}/complete",
  cancel: "/v1/visits/{visitId}/cancel",
  correct: "/v1/visits/{visitId}/correct",
  move: "/v1/visits/{visitId}/move",
  reassign: "/v1/visits/{visitId}/reassign",
} as const;

/** Answers a command with `reply`, after `then` has changed what the board shows. */
function onCommand(name: keyof typeof COMMANDS, reply: unknown, then?: () => void) {
  server.use(
    mockApi.post(COMMANDS[name], ({ body, request }) => {
      sent.push({ path: new URL(request.url).pathname, body });
      then?.();
      return (reply instanceof Response ? reply.clone() : reply) as never;
    }),
  );
}

const click = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("button", { name }));
const panel = () => screen.findByRole("region", { name: "Dr. Rajesh Kulkarni" });
const names = async () =>
  within(await panel())
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getByRole("link").textContent);

describe("/queue", () => {
  it("shows each doctor's queue in order, the waits and the day's numbers", async () => {
    openAs("/queue", RECEPTION);
    expect(await names()).toEqual(["Anjali Deshpande", "Mohan Verma", "Kavita Rao"]);
    const region = await panel();
    expect(within(region).getByText("Sunita Deshmukh")).toBeInTheDocument();
    expect(within(region).getByText("40 min wait")).toHaveClass("text-on-warning-container");
    expect(within(region).getAllByText("15 min wait")).toHaveLength(2);
    expect(screen.getByText(/^Friday, 25 Dec 2026 · /)).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Seen today" })).toHaveAttribute(
      "aria-valuemax",
      "4",
    );
    // The reason is health data: not on the front desk's screen.
    expect(screen.queryByText("Fever for 3 days")).toBeNull();
    // The rail counts everyone who waits.
    expect(screen.getByRole("link", { name: /^Queue ?3$/ })).toBeInTheDocument();
  });

  it("filters by doctor through the URL", async () => {
    const { router } = openAs("/queue", RECEPTION);
    await userEvent.click(await screen.findByRole("link", { name: /^Dr. Meera Deshmukh/ }));
    expect(router.state.location.search).toBe(`?doctor=${MEERA}`);
    expect(screen.queryByRole("region", { name: "Dr. Rajesh Kulkarni" })).toBeNull();
    expect(screen.getByRole("region", { name: "Dr. Meera Deshmukh" })).toBeInTheDocument();
  });

  it("Mark consulting names who it completes, and Undo brings that patient back", async () => {
    const started = { ...ANJALI, status: "consulting" as const, version: 2 };
    onCommand("start", { ...started, replacedVisitId: SUNITA.id }, () => {
      current = board({ doctors: [doctor({ consulting: started, waiting: [MOHAN, KAVITA] })] });
    });
    onCommand("correct", { ...ANJALI, version: 3 }, () => {
      current = board();
    });
    openAs("/queue", RECEPTION);
    await click("Mark consulting: Anjali Deshpande");
    expect(
      await screen.findByText(
        "Anjali Deshpande is in consultation · visit of Sunita Deshmukh completed",
      ),
    ).toBeInTheDocument();
    expect(await names()).toEqual(["Mohan Verma", "Kavita Rao"]);
    await click("Undo");
    expect(await screen.findByText("Undone for Anjali Deshpande")).toBeInTheDocument();
    expect(await names()).toHaveLength(3);
    expect(sent.map((s) => s.body)).toEqual([
      { expectedVersion: 1, expectedConsultingVisitId: SUNITA.id },
      { expectedVersion: 2, to: "waiting", reopenVisitId: SUNITA.id },
    ]);
  });

  it("somebody else was first: nothing looks saved, the reason shows, the queue is read again", async () => {
    onCommand("start", problem("stale_version", 409), () => {
      current = board({ doctors: [doctor({ consulting: ANJALI, waiting: [MOHAN] })] });
    });
    openAs("/queue", RECEPTION);
    await click("Mark consulting: Anjali Deshpande");
    expect(await screen.findByText(/changed by someone else/)).toBeInTheDocument();
    expect(await names()).toEqual(["Mohan Verma"]);
    expect(screen.queryByText(/is in consultation ·/)).toBeNull();
  });

  it("a move shows at once, and goes back when the API refuses it", async () => {
    let answer: (() => void) | undefined;
    server.use(
      mockApi.post("/v1/visits/{visitId}/move", async ({ body }) => {
        sent.push({ path: "", body });
        await new Promise<void>((resolve) => {
          answer = resolve;
        });
        return problem("stale_version", 409);
      }),
    );
    openAs("/queue", RECEPTION);
    await click("Move Mohan Verma up");
    await waitFor(async () =>
      expect(await names()).toEqual(["Mohan Verma", "Anjali Deshpande", "Kavita Rao"]),
    );
    await waitFor(() =>
      expect(sent).toEqual([
        { path: "", body: { expectedVersion: 1, direction: "up", swapWithVisitId: ANJALI.id } },
      ]),
    );
    answer?.();
    expect(await screen.findByText(/changed by someone else/)).toBeInTheDocument();
    expect(await names()).toEqual(["Anjali Deshpande", "Mohan Verma", "Kavita Rao"]);
  });

  it("a saved move can be undone: the same two change places again", async () => {
    onCommand("move", { ...MOHAN });
    openAs("/queue", RECEPTION);
    await click("Move Mohan Verma up");
    expect(await screen.findByText("Mohan Verma moved to #1")).toBeInTheDocument();
    await click("Undo");
    expect(await screen.findByText("Undone for Mohan Verma")).toBeInTheDocument();
    expect(sent.map((s) => s.body)).toEqual([
      { expectedVersion: 1, direction: "up", swapWithVisitId: ANJALI.id },
      { expectedVersion: 1, direction: "down", swapWithVisitId: ANJALI.id },
    ]);
  });

  it("Mark completed can be undone", async () => {
    onCommand("complete", { ...SUNITA, status: "completed", version: 2 });
    onCommand("correct", { ...SUNITA, version: 3 });
    openAs("/queue", RECEPTION);
    await click("Mark completed");
    expect(await screen.findByText("Visit of Sunita Deshmukh completed")).toBeInTheDocument();
    await click("Undo");
    await screen.findByText("Undone for Sunita Deshmukh");
    expect(sent.map((s) => s.body)).toEqual([
      { expectedVersion: 1 },
      { expectedVersion: 2, to: "consulting" },
    ]);
  });

  it("marks a delayed doctor in the tabs and the numbers", async () => {
    current = board({
      doctors: [
        doctor({ waiting: [ANJALI] }),
        doctor({
          doctorId: MEERA,
          fullName: "Dr. Meera Deshmukh",
          availability: { doctorId: MEERA, status: "delayed" },
        }),
      ],
    });
    openAs("/queue", RECEPTION);
    const tab = await screen.findByRole("link", { name: /^Dr. Meera Deshmukh/ });
    expect(within(tab).getByText("Delayed")).toBeInTheDocument();
    expect(screen.getByText("of 2 · 1 delayed")).toBeInTheDocument();
  });

  it("a line at the top leads to who has arrived but is in no queue", async () => {
    current = board({
      arrived: [visit(8, "Farida Sheikh", { status: "registered", doctorName: undefined })],
    });
    openAs("/queue", RECEPTION);
    expect(await screen.findByText("1 patient has arrived")).toBeInTheDocument();
    expect(screen.getByText("Not chosen")).toBeInTheDocument();
    await click("Show");
    expect(screen.getByRole("heading", { name: "Arrived, not in a queue (1)" })).toHaveFocus();
  });

  it("finished visits stay closed until someone needs one", async () => {
    current = board({
      finished: [{ ...KAVITA, status: "completed", completedAt: "2026-12-25T04:50:00.000Z" }],
    });
    openAs("/queue", RECEPTION);
    expect(await screen.findByText(/^1 completed, 0 cancelled/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Correct status: Kavita Rao" })).toBeNull();
    await click("Show: Finished today (1)");
    expect(screen.getByRole("button", { name: "Correct status: Kavita Rao" })).toBeVisible();
  });

  it("the first cannot go up, the last cannot go down", async () => {
    openAs("/queue", RECEPTION);
    expect(await screen.findByRole("button", { name: "Move Anjali Deshpande up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Kavita Rao down" })).toBeDisabled();
  });

  it("reassign offers only doctors who take patients", async () => {
    current = board({
      doctors: [
        doctor({ waiting: [ANJALI] }),
        doctor({ doctorId: MEERA, fullName: "Dr. Meera Deshmukh" }),
        doctor({
          doctorId: "00000000-0000-7000-8000-000000000903",
          fullName: "Dr. Anil Joshi",
          availability: { doctorId: MEERA, status: "absent" },
        }),
      ],
    });
    onCommand("reassign", { ...ANJALI, doctorId: MEERA, doctorName: "Dr. Meera Deshmukh" });
    openAs("/queue", RECEPTION);
    await click("Reassign Anjali Deshpande");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("option", { name: /Anil Joshi · Absent/ })).toBeDisabled();
    expect(within(dialog).queryByRole("option", { name: /Kulkarni/ })).toBeNull();
    await userEvent.click(within(dialog).getByRole("button", { name: "Reassign" }));
    expect(within(dialog).getByText("Choose a doctor.")).toBeInTheDocument();
    await userEvent.selectOptions(within(dialog).getByRole("combobox"), MEERA);
    await userEvent.click(within(dialog).getByRole("button", { name: "Reassign" }));
    expect(
      await screen.findByText("Anjali Deshpande moved to the queue of Dr. Meera Deshmukh"),
    ).toBeInTheDocument();
    // Undo sends them back, and says that their old place is gone.
    await click("Undo");
    expect(
      await screen.findByText(
        "Anjali Deshpande is back with Dr. Rajesh Kulkarni, at the end of the queue",
      ),
    ).toBeInTheDocument();
    expect(sent.map((s) => s.body)).toEqual([
      { expectedVersion: 1, doctorId: MEERA },
      { expectedVersion: 1, doctorId: KULKARNI },
    ]);
  });

  it("cancel takes an optional reason and can be undone", async () => {
    const cancelled = { ...MOHAN, status: "cancelled" as const, version: 2 };
    onCommand("cancel", { ...cancelled, cancelledFrom: "waiting" }, () => {
      current = board({ doctors: [doctor({ waiting: [ANJALI] })] });
    });
    onCommand("correct", { ...MOHAN, version: 3 });
    openAs("/queue", RECEPTION);
    await click("Cancel visit: Mohan Verma");
    await userEvent.type(await screen.findByLabelText(/^Reason/), " Had to leave ");
    await click("Cancel visit");
    expect(await screen.findByText("Visit of Mohan Verma cancelled")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    await click("Undo");
    await screen.findByText("Undone for Mohan Verma");
    expect(sent.map((s) => s.body)).toEqual([
      { expectedVersion: 1, reason: "Had to leave" },
      { expectedVersion: 2, to: "waiting" },
    ]);
  });

  it("corrects a wrong start, and can put the previous patient back in the room", async () => {
    const wrong = { ...SUNITA, replacedVisitId: KAVITA.id };
    current = board({
      doctors: [doctor({ consulting: wrong })],
      finished: [{ ...KAVITA, status: "completed", completedAt: "2026-12-25T04:50:00.000Z" }],
    });
    onCommand("correct", { ...SUNITA, status: "waiting" });
    openAs("/queue", RECEPTION);
    await click("Correct status");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getAllByRole("radio")).toHaveLength(2);
    await userEvent.click(within(dialog).getByRole("radio", { name: /^Waiting/ }));
    expect(
      within(dialog).getByRole("switch", { name: "Also put Kavita Rao back in consultation" }),
    ).toBeChecked();
    await userEvent.click(within(dialog).getByRole("button", { name: "Correct status" }));
    await screen.findByText("Sunita Deshmukh is now: Waiting");
    expect(sent[0]?.body).toEqual({
      expectedVersion: 1,
      to: "waiting",
      reopenVisitId: KAVITA.id,
    });
  });

  it("visits of an earlier day can only end: a step where there is one, else a correction", async () => {
    current = board({
      earlier: [visit(7, "Vikram Joshi", { clinicDate: "2026-12-24" })],
    });
    onCommand("correct", { ...MOHAN, status: "completed" }, () => {
      current = board();
    });
    openAs("/queue", RECEPTION);
    expect(await screen.findByText("1 unfinished visit from an earlier day")).toBeInTheDocument();
    expect(screen.getByText("24 Dec 2026 · Vikram Joshi")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Completed: Vikram Joshi" })).toBeNull();
    await click("Reconcile");
    await click("Completed: Vikram Joshi");
    expect(await screen.findByText("Visit of Vikram Joshi completed")).toBeInTheDocument();
    // It could not go back to where it was.
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(sent[0]?.body).toEqual({ expectedVersion: 1, to: "completed" });
    expect(screen.queryByText(/from an earlier day/)).toBeNull();
  });

  it("availability is saved at once with what the screen showed; a blocked queue says so", async () => {
    server.use(
      mockApi.post("/v1/doctors/{doctorId}/availability", ({ body }) => {
        sent.push({ path: "", body });
        current = board({
          doctors: [
            doctor({ waiting: [ANJALI], availability: { doctorId: MEERA, status: "absent" } }),
          ],
        });
        return { doctorId: MEERA, status: "absent" as const };
      }),
    );
    openAs("/queue", RECEPTION);
    await userEvent.selectOptions(
      await screen.findByRole("combobox", { name: "Availability of Dr. Rajesh Kulkarni" }),
      "absent",
    );
    expect(await screen.findByText(/The 1 waiting patient stays/)).toBeInTheDocument();
    expect(screen.getByText("Availability is now: Absent")).toBeInTheDocument();
    expect(sent[0]?.body).toEqual({ status: "absent", expectedStatus: "available" });
  });

  it("closes the day after naming what is open, and reopens it with one click", async () => {
    server.use(
      mockApi.post("/v1/clinic-day/close", ({ body }) => {
        sent.push({ path: "", body });
        current = board({ closure: CLOSURE });
        return CLOSURE;
      }),
      mockApi.post("/v1/clinic-day/reopen", ({ body }) => {
        sent.push({ path: "", body });
        current = board();
        return { ...CLOSURE, reopenedAt: "2026-12-25T05:01:00.000Z" };
      }),
    );
    current = { ...current, expected: [expected()] };
    openAs("/queue", RECEPTION);
    await click("Close clinic day");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("1 appointment not yet arrived")).toBeInTheDocument();
    expect(within(dialog).getByText("1 visit in consultation")).toBeInTheDocument();
    expect(within(dialog).getByText("3 visits waiting in queues")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Close day" }));
    expect(
      await screen.findByText("Clinic day closed at 10:25 am by Priya Nair"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close clinic day" })).toBeNull();
    // Work on visits that exist goes on.
    expect(screen.getByRole("button", { name: "Mark completed" })).toBeEnabled();
    await click("Reopen day");
    expect(await screen.findByText("The clinic day is open again")).toBeInTheDocument();
    expect(sent.map((s) => s.body)).toEqual([
      { id: expect.any(String) },
      { closureId: CLOSURE.id },
    ]);
  });
});

describe("a patient who came for an appointment", () => {
  it("shows its time as the visit type", async () => {
    const came = { type: "appointment" as const, appointmentAt: "2026-12-25T05:00:00.000Z" };
    current = board({ doctors: [doctor({ waiting: [{ ...KAVITA, ...came }] })] });
    openAs("/queue", RECEPTION);
    expect(await screen.findByText("Appt · 10:30 am")).toBeInTheDocument();
  });
});

describe("live updates", () => {
  it("reads the queue again after a signal, on the clinic's private channel", async () => {
    const { supabase } = openAs("/queue", RECEPTION);
    expect(await names()).toHaveLength(3);
    expect(await screen.findByText(/^Live · /)).toBeInTheDocument();
    expect(supabase.fake.channel).toHaveBeenCalledWith(
      "clinic:00000000-0000-7000-8000-000000000002",
      { config: { private: true } },
    );
    current = board({ doctors: [doctor({ waiting: [KAVITA] })] });
    act(() => supabase.live.signal?.());
    await waitFor(async () => expect(await names()).toEqual(["Kavita Rao"]));
  });

  it("offline: says so and offers nothing that could not be saved", async () => {
    openAs("/queue", RECEPTION);
    await names();
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event("offline")));
    expect(await screen.findByText("No internet connection")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark completed" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Mohan Verma up" })).toBeDisabled();
    expect(await names()).toHaveLength(3);
    online.mockRestore();
    current = board({ doctors: [doctor({ waiting: [KAVITA] })] });
    act(() => void window.dispatchEvent(new Event("online")));
    await waitFor(async () => expect(await names()).toEqual(["Kavita Rao"]));
    expect(screen.queryByText("No internet connection")).toBeNull();
  });

  it("a failed refresh keeps the queue on screen, marked as possibly old", async () => {
    const { supabase } = openAs("/queue", RECEPTION);
    await names();
    server.use(mockApi.get("/v1/queues/today", () => problem("internal_error", 500)));
    act(() => supabase.live.signal?.());
    expect(await screen.findByText("This page may be out of date")).toBeInTheDocument();
    expect(await names()).toHaveLength(3);
    server.use(mockApi.get("/v1/queues/today", () => current));
    await click("Refresh queue");
    await waitFor(() => expect(screen.queryByText("This page may be out of date")).toBeNull());
  });
});
