import type {
  CreateAppointmentRequest,
  CreateFollowUpRequest,
  FollowUp,
  FollowUpView,
  LogCallRequest,
} from "@oneswasth/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openAs, startInEnglish } from "../../app";
import { mockApi, problem } from "../../msw/http";
import { server } from "../../msw/server";
import { at, quietBoard } from "../appointments/helpers";
import { RAMESH } from "../patients/helpers";
import { KULKARNI, MEERA, RECEPTION, visit } from "../queue/helpers";
import { BOOKED, CANCELLED, COUGH, DONE, followUp, HERE, list, REVIEW, TODAY } from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

let due: FollowUp[];
let asked: URLSearchParams[];

startInEnglish();
beforeEach(() => {
  due = [COUGH, REVIEW, HERE, BOOKED];
  asked = [];
  server.use(
    mockApi.get("/v1/queues/today", () => quietBoard()),
    mockApi.get("/v1/follow-ups", ({ request }) => {
      const query = new URL(request.url).searchParams;
      asked.push(query);
      const shown = { due, upcoming: [], completed: [DONE], cancelled: [CANCELLED] };
      return list(shown[query.get("view") as FollowUpView]);
    }),
  );
});

const rowOf = async (name: string) =>
  within((await screen.findByRole("link", { name })).closest("tr") as HTMLElement);
const button = (name: string | RegExp) => screen.findByRole("button", { name });
const click = async (name: string | RegExp) => userEvent.click(await button(name));
const pick = async (name: string) => userEvent.click(await screen.findByRole("menuitem", { name }));
const more = (name: string) => click(`More actions: ${name}`);

describe("/follow-ups", () => {
  it("shows who is due, and offers what fits where each one stands", async () => {
    openAs("/follow-ups", RECEPTION);
    const cough = await rowOf("Vikram Joshi");
    expect(cough.getByText("Overdue")).toBeInTheDocument();
    expect(cough.getByText("23 Dec 2026")).toBeInTheDocument();
    expect(cough.getByText(/^Unassigned/)).toBeInTheDocument();
    expect(cough.getByText("Phone call")).toBeInTheDocument();
    expect(cough.getByRole("button", { name: "Log call: Vikram Joshi" })).toBeInTheDocument();

    const review = await rowOf("Ramesh Patil");
    expect(review.getByText("Due today")).toBeInTheDocument();
    expect(review.getByRole("link", { name: "VIS-1988" })).toBeInTheDocument();
    expect(review.getByRole("button", { name: /^Book appointment/ })).toBeInTheDocument();
    expect(review.getByRole("button", { name: /^Add to queue/ })).toBeInTheDocument();
    expect(review.queryByRole("button", { name: /^Log call/ })).toBeNull();

    const here = await rowOf("Kavita Shinde");
    expect(here.getByText("In clinic today")).toBeInTheDocument();
    expect(here.queryByRole("button", { name: /^Book|^Add/ })).toBeNull();

    const booked = await rowOf("Lata Iyer");
    expect(booked.getByText("Booked · 26 Dec 2026, 10:30 am")).toBeInTheDocument();
    expect(booked.queryByRole("button", { name: /^Book|^Add/ })).toBeNull();
    // Nothing was sent, so nothing says so.
    expect(screen.queryByText(/delivered|sent|scheduled/i)).toBeNull();
  });

  it("the strip and the tabs carry the counts", async () => {
    openAs("/follow-ups", RECEPTION);
    const strip = await screen.findByRole("region", { name: "Follow-up summary" });
    expect(strip).toHaveTextContent("Overdue1Due today3Next 7 days2Calls to make1");
    expect(screen.getByRole("link", { name: /^Due and overdue/ })).toHaveTextContent("4");
    expect(screen.getByRole("link", { name: /^Upcoming/ })).toHaveTextContent("5");
  });

  it("tab and doctor are in the URL and in the request", async () => {
    const { router } = openAs("/follow-ups", RECEPTION);
    await rowOf("Ramesh Patil");
    await userEvent.selectOptions(screen.getByLabelText("Doctor"), "Unassigned");
    await waitFor(() => expect(asked.at(-1)?.get("doctorId")).toBe("unassigned"));
    await userEvent.click(screen.getByRole("link", { name: /^Upcoming/ }));
    expect(await screen.findByText("Nothing here")).toBeInTheDocument();
    expect(asked.at(-1)?.get("view")).toBe("upcoming");
    expect(router.state.location.search).toBe("?doctor=unassigned&view=upcoming");
  });

  it("a closed one says how it ended; one its visit completed cannot be reopened here", async () => {
    const reopened = vi.fn();
    server.use(
      mockApi.post("/v1/follow-ups/{followUpId}/reopen", ({ body }) => {
        reopened(body);
        return REVIEW;
      }),
    );
    openAs("/follow-ups?view=completed", RECEPTION);
    const done = await rowOf("Ramesh Patil");
    expect(done.getByText("24 Dec 2026")).toBeInTheDocument();
    expect(done.getByRole("link", { name: "VIS-2033" })).toBeInTheDocument();
    expect(done.queryByRole("button")).toBeNull();
    expect(done.getByRole("link", { name: "Open profile: Ramesh Patil" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: /^Cancelled/ }));
    expect(await screen.findByText("Reason: Moved away")).toBeInTheDocument();
    await more("Ramesh Patil");
    await pick("Make active again");
    expect(await screen.findByText("Follow-up of Ramesh Patil is active again")).toBeVisible();
    expect(reopened).toHaveBeenCalledWith({ expectedVersion: CANCELLED.version });
  });

  it("opens the profile from the menu of an active one", async () => {
    const { router } = openAs("/follow-ups", RECEPTION);
    await more("Ramesh Patil");
    await pick("Open profile");
    await waitFor(() => expect(router.state.location.pathname).toBe(`/patients/${RAMESH.id}`));
  });

  it("notes what came of a call", async () => {
    const calls: LogCallRequest[] = [];
    server.use(
      mockApi.post("/v1/follow-ups/{followUpId}/calls", ({ body }) => {
        calls.push(body as LogCallRequest);
        const lastCall = { outcome: "no_answer" as const, at: "2026-12-25T05:00:00.000Z" };
        due = [{ ...COUGH, lastCall }];
        return { ...COUGH, lastCall };
      }),
    );
    openAs("/follow-ups", RECEPTION);
    await click("Log call: Vikram Joshi");
    await pick("No answer");
    expect(await screen.findByText("Call to Vikram Joshi noted: No answer")).toBeInTheDocument();
    expect(await screen.findByText("No answer · 25 Dec 2026")).toBeInTheDocument();
    expect(calls).toEqual([{ id: expect.any(String), outcome: "no_answer" }]);
  });

  it("completes by hand, with Undo", async () => {
    const saved = followUp(1, {
      status: "completed",
      dueState: undefined,
      completedAt: "2026-12-25T05:00:00.000Z",
      version: 3,
    });
    const reopened = vi.fn();
    server.use(
      mockApi.post("/v1/follow-ups/{followUpId}/complete", () => {
        due = [COUGH];
        return saved;
      }),
      mockApi.post("/v1/follow-ups/{followUpId}/reopen", ({ body }) => {
        reopened(body);
        due = [COUGH, REVIEW];
        return REVIEW;
      }),
    );
    openAs("/follow-ups", RECEPTION);
    await more("Ramesh Patil");
    await pick("Mark completed");
    expect(await screen.findByText("Follow-up of Ramesh Patil completed")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("link", { name: "Ramesh Patil" })).toBeNull());
    await click("Undo");
    expect(await screen.findByRole("link", { name: "Ramesh Patil" })).toBeInTheDocument();
    expect(reopened).toHaveBeenCalledWith({ expectedVersion: 3 });
  });

  it("cancels with a reason, and keeps the dialog open when a colleague was first", async () => {
    const bodies: unknown[] = [];
    server.use(
      mockApi.post("/v1/follow-ups/{followUpId}/cancel", ({ body }) => {
        bodies.push(body);
        if (bodies.length === 1) {
          due = [{ ...REVIEW, version: 7 }];
          return problem("stale_version", 409);
        }
        return { ...CANCELLED, version: 8 };
      }),
    );
    openAs("/follow-ups", RECEPTION);
    await more("Ramesh Patil");
    await pick("Cancel follow-up");
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Cancel the follow-up of Ramesh Patil?")).toBeInTheDocument();
    await userEvent.type(dialog.getByLabelText(/^Reason/), "Moved away");
    const confirm = dialog.getByRole("button", { name: "Cancel follow-up" });
    await userEvent.click(confirm);
    expect(await dialog.findByText(/changed by someone else/)).toBeInTheDocument();
    await waitFor(() => expect(confirm).toBeEnabled());
    await userEvent.click(confirm);
    expect(await screen.findByText("Follow-up of Ramesh Patil cancelled")).toBeInTheDocument();
    expect(bodies).toEqual([
      { expectedVersion: 2, reason: "Moved away" },
      { expectedVersion: 7, reason: "Moved away" },
    ]);
  });

  it("edits only what was changed; a date that has passed may stay", async () => {
    const bodies: unknown[] = [];
    server.use(
      mockApi.patch("/v1/follow-ups/{followUpId}", ({ body }) => {
        bodies.push(body);
        return COUGH;
      }),
    );
    openAs("/follow-ups", RECEPTION);
    await more("Vikram Joshi");
    await pick("Edit");
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByLabelText(/^Due date/)).toHaveValue("2026-12-23");
    // He has no mobile, and is to be called.
    expect(dialog.getByText("This patient has no mobile number yet.")).toBeInTheDocument();
    await userEvent.selectOptions(dialog.getByLabelText("Doctor"), MEERA);
    await userEvent.clear(dialog.getByLabelText(/^Instructions/));
    await userEvent.click(dialog.getByRole("button", { name: "Save follow-up" }));
    expect(await screen.findByText("Follow-up of Vikram Joshi saved")).toBeInTheDocument();
    expect(bodies).toEqual([{ expectedVersion: 2, assignedDoctorId: MEERA, instructions: null }]);
  });

  it("creates one for a patient found by name, starting with the clinic's reminder", async () => {
    const created: CreateFollowUpRequest[] = [];
    server.use(
      mockApi.post("/v1/patients/search", () => ({ items: [RAMESH] })),
      mockApi.post("/v1/follow-ups", ({ body }) => {
        created.push(body as CreateFollowUpRequest);
        return followUp(1, { dueDate: "2027-01-08" });
      }),
    );
    openAs("/follow-ups", RECEPTION);
    await rowOf("Ramesh Patil");
    await waitFor(async () => expect(await button("Create follow-up")).toBeEnabled());
    await click("Create follow-up");
    const dialog = within(await screen.findByRole("dialog"));
    const save = dialog.getByRole("button", { name: "Save follow-up" });
    await userEvent.click(save);
    expect(dialog.getByText("Choose a patient.")).toBeInTheDocument();
    expect(dialog.getByText("Choose a day from today up to 24 Dec 2028.")).toBeInTheDocument();
    // Only someone registered can have a follow-up.
    expect(dialog.getByRole("searchbox")).toHaveAttribute("placeholder", "Search name or mobile");
    await userEvent.type(dialog.getByRole("searchbox"), "Ram");
    await userEvent.click(await dialog.findByRole("button", { name: /Ramesh Patil/ }));
    expect(dialog.getByLabelText("Reminder")).toHaveValue("sms");
    fireEvent.change(dialog.getByLabelText(/^Due date/), { target: { value: "2027-01-08" } });
    await userEvent.type(dialog.getByLabelText(/^Instructions/), " Bring the HbA1c report ");
    await userEvent.click(save);
    expect(
      await screen.findByText("Follow-up of Ramesh Patil saved for 8 Jan 2027"),
    ).toBeInTheDocument();
    expect(created).toEqual([
      {
        id: expect.any(String),
        patientId: RAMESH.id,
        dueDate: "2027-01-08",
        reminderChannel: "sms",
        instructions: "Bring the HbA1c report",
      },
    ]);
  });

  it("books an appointment from one; the patient is fixed", async () => {
    const bookedBodies: CreateAppointmentRequest[] = [];
    const slot = at("11:00");
    server.use(
      mockApi.get("/v1/doctors/{doctorId}/slots", () => ({
        date: TODAY,
        slotMinutes: 15,
        slots: [slot],
      })),
      mockApi.post("/v1/appointments", ({ body }) => {
        const wanted = body as CreateAppointmentRequest;
        bookedBodies.push(wanted);
        return {
          id: wanted.id,
          status: "scheduled" as const,
          startsAt: slot,
          slotMinutes: 15,
          clinicDate: TODAY,
          patient: REVIEW.patient,
          doctorId: KULKARNI,
          doctorName: "Dr. Rajesh Kulkarni",
          version: 1,
        };
      }),
    );
    openAs("/follow-ups", RECEPTION);
    await click("Book appointment: Ramesh Patil");
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Ramesh Patil")).toBeInTheDocument();
    expect(dialog.queryByRole("button", { name: "Change" })).toBeNull();
    expect(dialog.getByLabelText(/^Doctor/)).toHaveValue(KULKARNI);
    expect(dialog.getByLabelText(/^Reason/)).toHaveValue("BP and fasting sugar review");
    await userEvent.click(await dialog.findByText("11:00 am"));
    await userEvent.click(dialog.getByRole("button", { name: "Book appointment" }));
    expect(await screen.findByText(/^Appointment of Ramesh Patil booked/)).toBeInTheDocument();
    expect(bookedBodies[0]).toMatchObject({
      patientId: RAMESH.id,
      followUp: { id: REVIEW.id, expectedVersion: 2 },
    });
  });

  it("adds someone to the queue for it, ticked already", async () => {
    const bodies: unknown[] = [];
    server.use(
      mockApi.get("/v1/patients/{patientId}/follow-ups", {
        items: [REVIEW],
        clinicDate: TODAY,
      }),
      mockApi.post("/v1/visits", ({ body }) => {
        bodies.push(body);
        return visit(9, RAMESH.fullName);
      }),
    );
    openAs("/follow-ups", RECEPTION);
    await click("Add to queue: Ramesh Patil");
    const dialog = within(await screen.findByRole("dialog"));
    expect(await dialog.findByRole("checkbox", { name: /BP and fasting/ })).toBeChecked();
    await userEvent.selectOptions(dialog.getByLabelText(/^Doctor/), KULKARNI);
    await userEvent.click(dialog.getAllByRole("button", { name: "Add to queue" }).at(-1) as never);
    await waitFor(() =>
      expect(bodies[0]).toMatchObject({ followUps: [{ id: REVIEW.id, expectedVersion: 2 }] }),
    );
  });

  it("is reception's page: a doctor is sent home", async () => {
    const { router } = openAs("/follow-ups", { roles: ["doctor"] });
    await screen.findByRole("heading", { name: "Dashboard" });
    expect(router.state.location.pathname).toBe("/dashboard");
  });
});
