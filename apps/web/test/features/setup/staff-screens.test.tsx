import type { DoctorDateException, DoctorDetail, ReceptionistSummary } from "@oneswasth/shared";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { me, openAs, startInEnglish } from "../../app";
import { mockApi, problem } from "../../msw/http";
import { server } from "../../msw/server";
import { CLINIC, DOCTOR, DOCTOR_SUMMARY, HOURS, RECEPTIONIST, SETUP } from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

const serveBase = () =>
  server.use(
    mockApi.get("/v1/me", () => me({ roles: ["owner"], access: "inactive" })),
    mockApi.get("/v1/clinic/setup", () => SETUP),
    mockApi.get("/v1/clinic", () => CLINIC),
    mockApi.get("/v1/clinic/hours", () => HOURS),
  );

startInEnglish();
beforeEach(() => {
  serveBase();
});

describe("/setup/doctors", () => {
  it("lists doctors with the Owner chip and status; Add Doctor explains who creates accounts", async () => {
    server.use(mockApi.get("/v1/doctors", () => ({ items: [DOCTOR_SUMMARY] })));
    openAs("/setup/doctors");
    expect(await screen.findByText("Dr Asha Rao")).toBeInTheDocument();
    expect(screen.getByText("General medicine · Owner")).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Room 1" })).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Schedule set")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dr Asha Rao" })).toHaveAttribute(
      "href",
      `/setup/doctors/${DOCTOR.id}`,
    );

    await userEvent.click(screen.getByRole("button", { name: "Add doctor" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(/OneSwasth support adds new doctor accounts/),
    ).toBeInTheDocument();
  });

  it("shows today's availability next to the status", async () => {
    server.use(
      mockApi.get("/v1/me", () => me({ roles: ["owner"], access: "active" })),
      mockApi.get("/v1/doctors", () => ({ items: [DOCTOR_SUMMARY] })),
      mockApi.get("/v1/doctor-availability", () => ({
        items: [{ doctorId: DOCTOR.id, status: "delayed" as const }],
      })),
    );
    openAs("/setup/doctors");
    expect(await screen.findByText("Delayed")).toBeInTheDocument();
  });

  it("no doctors: the empty state", async () => {
    server.use(mockApi.get("/v1/doctors", () => ({ items: [] })));
    openAs("/setup/doctors");
    expect(await screen.findByText("No doctors added yet")).toBeInTheDocument();
  });

  it("a receptionist-only user is sent home, not shown the screen", async () => {
    server.use(mockApi.get("/v1/me", () => me({ roles: ["receptionist"], access: "active" })));
    const { router } = openAs("/setup/doctors");
    await screen.findByRole("heading", { name: "Dashboard" });
    expect(router.state.location.pathname).toBe("/dashboard");
  });
});

describe("/setup/doctors/:doctorId", () => {
  let leave: DoctorDateException[] = [];
  beforeEach(() => {
    leave = [];
  });
  const serveDoctor = (doctor: () => DoctorDetail = () => DOCTOR) =>
    server.use(
      mockApi.get("/v1/doctors/{doctorId}", () => doctor()),
      mockApi.get("/v1/doctors/{doctorId}/date-exceptions", () => ({ items: leave })),
    );

  it("saves only the changed profile fields with the version", async () => {
    serveDoctor();
    let body: unknown;
    server.use(
      mockApi.patch("/v1/doctors/{doctorId}", ({ body: b }) => {
        body = b;
        return DOCTOR;
      }),
    );
    openAs(`/setup/doctors/${DOCTOR.id}`);
    const room = await screen.findByLabelText(/^Room/);
    await userEvent.clear(room);
    await userEvent.type(room, "Room 4");
    await userEvent.selectOptions(screen.getByLabelText("Appointment length"), "20");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(body).toEqual({ expectedVersion: 5, room: "Room 4", slotMinutes: 20 }),
    );
  });

  const monday = () => screen.getByRole("button", { name: /^Monday:/ });
  const save = () => userEvent.click(screen.getByRole("button", { name: "Save" }));
  const openTab = (name: RegExp) => userEvent.click(screen.getByRole("link", { name }));

  it("warns about a block outside the clinic hours, and still saves the schedule", async () => {
    serveDoctor();
    let body: unknown;
    server.use(
      mockApi.patch("/v1/doctors/{doctorId}/schedule", ({ body: b }) => {
        body = b;
        return DOCTOR;
      }),
    );
    openAs(`/setup/doctors/${DOCTOR.id}?tab=schedule`);
    // Saturday 10:00-20:00 is outside the clinic's hours (closed Saturdays), Monday 10-14 is inside
    expect(
      await screen.findByText(/1 block is outside the clinic's opening hours/),
    ).toBeInTheDocument();

    await userEvent.click(monday());
    await userEvent.selectOptions(screen.getByLabelText("Monday, block 1: ends"), "15:00");
    await save();
    await waitFor(() => expect(body).toBeDefined());
    expect(body).toEqual({
      expectedVersion: 5,
      blocks: [
        { weekday: 1, startsAt: "10:00", endsAt: "15:00" },
        { weekday: 6, startsAt: "10:00", endsAt: "20:00" },
      ],
    });
  });

  /** Edits the room on Profile and Monday's end on Weekly schedule. */
  const editBoth = async () => {
    const room = await screen.findByLabelText(/^Room/);
    await userEvent.clear(room);
    await userEvent.type(room, "Room 4");
    await openTab(/^Weekly schedule/);
    await userEvent.click(monday());
    await userEvent.selectOptions(screen.getByLabelText("Monday, block 1: ends"), "15:00");
  };

  it("one Save sends the schedule with the version the profile call returned", async () => {
    let doctor: DoctorDetail = DOCTOR;
    serveDoctor(() => doctor);
    const versions: number[] = [];
    server.use(
      mockApi.patch("/v1/doctors/{doctorId}", ({ body }) => {
        versions.push(body.expectedVersion);
        doctor = { ...doctor, room: "Room 4", version: 6 };
        return doctor;
      }),
      mockApi.patch("/v1/doctors/{doctorId}/schedule", ({ body }) => {
        versions.push(body.expectedVersion);
        doctor = { ...doctor, blocks: body.blocks, version: 7 };
        return doctor;
      }),
    );
    openAs(`/setup/doctors/${DOCTOR.id}`);
    await editBoth();
    await save();
    expect(await screen.findByText("All changes saved")).toBeInTheDocument();
    expect(versions).toEqual([5, 6]);
  });

  it("if the schedule fails, the profile stays saved and the schedule stays unsaved", async () => {
    let doctor: DoctorDetail = DOCTOR;
    serveDoctor(() => doctor);
    server.use(
      mockApi.patch("/v1/doctors/{doctorId}", () => {
        doctor = { ...doctor, room: "Room 4", version: 6 };
        return doctor;
      }),
      mockApi.patch("/v1/doctors/{doctorId}/schedule", () => problem("internal_error", 500)),
    );
    openAs(`/setup/doctors/${DOCTOR.id}`);
    await editBoth();
    await save();
    expect(await screen.findByText(/Something went wrong/)).toBeInTheDocument();
    expect(screen.getByText("Unsaved changes", { selector: "[role=status]" })).toBeInTheDocument();
    expect(screen.queryByText("All changes saved")).toBeNull();
    expect(screen.getByLabelText("Monday, block 1: ends")).toHaveValue("15:00");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("drafts survive a tab switch, and Discard drops both", async () => {
    serveDoctor();
    openAs(`/setup/doctors/${DOCTOR.id}`);
    await editBoth();
    await openTab(/^Profile/);
    expect(screen.getByLabelText(/^Room/)).toHaveValue("Room 4");
    await userEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByLabelText(/^Room/)).toHaveValue("Room 1");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("an invalid block sends nothing and opens its tab and day", async () => {
    serveDoctor();
    const patch = vi.fn();
    server.use(
      mockApi.patch("/v1/doctors/{doctorId}", () => {
        patch();
        return DOCTOR;
      }),
    );
    openAs(`/setup/doctors/${DOCTOR.id}`);
    await editBoth();
    await userEvent.selectOptions(screen.getByLabelText("Monday, block 1: ends"), "09:00");
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    await openTab(/^Profile/);
    await save();
    const error = await screen.findByText("The end time must be after the start time.");
    // The error can render one commit before the router's transition shows the Schedule tab.
    await waitFor(() => expect(error).toBeVisible());
    expect(monday()).toHaveAttribute("aria-expanded", "true");
    expect(patch).not.toHaveBeenCalled();
  });

  it("someone saved first: says so, with Reload", async () => {
    serveDoctor();
    server.use(mockApi.patch("/v1/doctors/{doctorId}", () => problem("stale_version", 409)));
    openAs(`/setup/doctors/${DOCTOR.id}`);
    await userEvent.type(await screen.findByLabelText(/^Room/), "x");
    await save();
    expect(await screen.findByText(/changed by someone else/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
  });

  it("leave: adds a day off and an additional working day, and cancels one after a confirm", async () => {
    serveDoctor();
    const sent: unknown[] = [];
    server.use(
      mockApi.post("/v1/doctors/{doctorId}/date-exceptions", ({ body }) => {
        sent.push(body);
        leave = [...leave, body as DoctorDateException];
        return body as DoctorDateException;
      }),
      mockApi.post("/v1/doctors/{doctorId}/date-exceptions/{exceptionId}/cancel", ({ request }) => {
        const id = request.url.split("/").at(-2);
        const [cancelled] = leave.filter((d) => d.id === id);
        leave = leave.filter((d) => d.id !== id);
        return cancelled as DoctorDateException;
      }),
    );
    openAs(`/setup/doctors/${DOCTOR.id}?tab=schedule`);
    expect(await screen.findByText("No leave or special days coming up")).toBeInTheDocument();
    const add = async (date: string) => {
      await userEvent.click(screen.getByRole("button", { name: "Add a day" }));
      const dialog = within(await screen.findByRole("dialog"));
      await userEvent.type(dialog.getByLabelText(/^Date/), date);
      return dialog;
    };
    const off = await add("2027-01-04");
    await userEvent.type(off.getByLabelText(/^Reason/), "Conference");
    await userEvent.click(off.getByRole("button", { name: "Add day" }));
    const day = within((await screen.findByText("4 Jan 2027 (Mon)")).closest("tr") as HTMLElement);
    expect(day.getByText("On leave")).toBeInTheDocument();

    // A Sunday, on which the week has nothing.
    const extra = await add("2027-01-10");
    await userEvent.click(extra.getByRole("radio", { name: "Other hours" }));
    await userEvent.selectOptions(extra.getByLabelText("Works until"), "08:00");
    await userEvent.click(extra.getByRole("button", { name: "Add day" }));
    expect(extra.getByRole("alert")).toHaveTextContent("The end time must be after the start time");
    await userEvent.selectOptions(extra.getByLabelText("Works until"), "13:00");
    await userEvent.click(extra.getByRole("button", { name: "Add day" }));
    expect(await screen.findByText("Additional working day")).toBeInTheDocument();
    expect(screen.getByText("9:00 am – 1:00 pm")).toBeInTheDocument();
    expect(sent).toEqual([
      { id: expect.any(String), date: "2027-01-04", kind: "unavailable", note: "Conference" },
      {
        id: expect.any(String),
        date: "2027-01-10",
        kind: "modified_hours",
        startsAt: "09:00",
        endsAt: "13:00",
      },
    ]);

    await userEvent.click(screen.getByRole("button", { name: "Cancel 4 Jan 2027 (Mon)" }));
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Yes, cancel day" }),
    );
    await waitFor(() => expect(screen.queryByText("4 Jan 2027 (Mon)")).toBeNull());
  });

  it("deactivate: reads the impact first, lists it, and confirms; the page then shows the new status", async () => {
    let doctor: DoctorDetail = DOCTOR;
    serveDoctor(() => doctor);
    server.use(
      mockApi.get("/v1/doctors/{doctorId}/deactivation-impact", () => ({
        activeDoctorsAfter: 0,
        setupBecomesIncomplete: true,
        isSelf: true,
        weeklyBlocksKept: 2,
        waitingVisits: 3,
        consultingVisits: 1,
        upcomingAppointments: 18,
        activeFollowUps: 2,
      })),
      mockApi.post("/v1/doctors/{doctorId}/deactivate", () => {
        doctor = { ...doctor, status: "deactivated" };
        return doctor;
      }),
    );
    openAs(`/setup/doctors/${DOCTOR.id}`);
    await userEvent.click(await screen.findByRole("button", { name: "Deactivate" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByText(/Their weekly schedule \(2 blocks\) is kept/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Their 18 upcoming appointments are kept and flagged for reception.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/^2 active follow-ups stay assigned/)).toBeInTheDocument();
    expect(within(dialog).getByText(/your own doctor role/)).toBeInTheDocument();
    expect(within(dialog).getByText(/goes back to setup incomplete/)).toBeInTheDocument();
    expect(within(dialog).getByText(/3 patients are waiting in their queue/)).toBeInTheDocument();
    expect(within(dialog).getByText(/A patient is in consultation with them/)).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole("button", { name: "Deactivate doctor" }));
    expect(await screen.findByRole("button", { name: "Reactivate" })).toBeInTheDocument();
    expect(screen.getAllByText("Deactivated").length).toBeGreaterThan(0);
  });

  it("reactivate is a single confirm", async () => {
    let doctor: DoctorDetail = { ...DOCTOR, status: "deactivated" };
    serveDoctor(() => doctor);
    const impact = vi.fn();
    server.use(
      mockApi.get("/v1/doctors/{doctorId}/deactivation-impact", () => {
        impact();
        return {
          activeDoctorsAfter: 0,
          setupBecomesIncomplete: false,
          isSelf: false,
          weeklyBlocksKept: 0,
          waitingVisits: 0,
          consultingVisits: 0,
          upcomingAppointments: 0,
          activeFollowUps: 0,
        };
      }),
      mockApi.post("/v1/doctors/{doctorId}/reactivate", () => {
        doctor = { ...doctor, status: "active" };
        return doctor;
      }),
    );
    openAs(`/setup/doctors/${DOCTOR.id}`);
    await userEvent.click(await screen.findByRole("button", { name: "Reactivate" }));
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Reactivate doctor" }),
    );
    expect(await screen.findByRole("button", { name: "Deactivate" })).toBeInTheDocument();
    expect(impact).not.toHaveBeenCalled();
  });

  it("an unknown doctor shows the problem with Retry instead of a blank page", async () => {
    server.use(mockApi.get("/v1/doctors/{doctorId}", () => problem("not_found", 404)));
    openAs(`/setup/doctors/${DOCTOR.id}`);
    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});

describe("/setup/receptionists", () => {
  const inactive: ReceptionistSummary = {
    ...RECEPTIONIST,
    id: "00000000-0000-7000-8000-0000000000e2",
    fullName: "Old Reception",
    status: "deactivated",
  };

  it("lists the accounts with the one-receptionist note", async () => {
    server.use(mockApi.get("/v1/receptionists", () => ({ items: [RECEPTIONIST, inactive] })));
    openAs("/setup/receptionists");
    expect(await screen.findByText("Meera Joshi")).toBeInTheDocument();
    expect(screen.getAllByText("+91 98765 43210")).toHaveLength(2);
    expect(screen.getByText("Maximum 1 active receptionist per clinic")).toBeInTheDocument();
    expect(screen.getByText("Previous receptionists")).toBeInTheDocument();
    expect(screen.getByText("Old Reception")).toBeInTheDocument();
  });

  it("deactivate asks first; the list then shows the new status", async () => {
    let people = [RECEPTIONIST];
    server.use(
      mockApi.get("/v1/receptionists", () => ({ items: people })),
      mockApi.post("/v1/receptionists/{receptionistId}/deactivate", () => {
        people = [{ ...RECEPTIONIST, status: "deactivated" }];
        return people[0] as never;
      }),
    );
    openAs("/setup/receptionists");
    await userEvent.click(await screen.findByRole("button", { name: /Deactivate: Meera Joshi/ }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(/will immediately lose receptionist access/),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Deactivate" }));
    expect(
      await screen.findByRole("button", { name: /Reactivate: Meera Joshi/ }),
    ).toBeInTheDocument();
  });

  it("reactivating while another one is active shows that problem in the dialog", async () => {
    server.use(
      mockApi.get("/v1/receptionists", () => ({ items: [RECEPTIONIST, inactive] })),
      mockApi.post("/v1/receptionists/{receptionistId}/reactivate", () =>
        problem("receptionist_already_active", 409),
      ),
    );
    openAs("/setup/receptionists");
    await userEvent.click(await screen.findByRole("button", { name: /Reactivate: Old Reception/ }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Reactivate" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
  });
});
