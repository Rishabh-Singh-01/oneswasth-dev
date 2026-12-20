import type { DoctorDetail, ReceptionistSummary } from "@oneswasth/shared";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { initI18n, setLanguage } from "../../../src/i18n";
import { mockApi, problem } from "../../msw/http";
import { server } from "../../msw/server";
import { me } from "../auth/helpers";
import { CLINIC, DOCTOR, DOCTOR_SUMMARY, HOURS, openAs, RECEPTIONIST, SETUP } from "./helpers";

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

beforeAll(async () => {
  await initI18n("en");
});
beforeEach(async () => {
  await setLanguage("en");
  serveBase();
});

describe("/setup/doctors", () => {
  it("lists doctors with the Owner chip and status; Add Doctor explains who creates accounts", async () => {
    server.use(mockApi.get("/v1/doctors", () => ({ items: [DOCTOR_SUMMARY] })));
    openAs("/setup/doctors");
    const row = (await screen.findByText("Dr Asha Rao")).closest("tr") as HTMLElement;
    expect(within(row).getByText("Owner")).toBeInTheDocument();
    expect(within(row).getByText("General medicine")).toBeInTheDocument();
    expect(within(row).getByText("Active")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: /Edit: Dr Asha Rao/ })).toHaveAttribute(
      "href",
      `/setup/doctors/${DOCTOR.id}`,
    );

    await userEvent.click(screen.getByRole("button", { name: "Add doctor" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/created by OneSwasth support/)).toBeInTheDocument();
  });

  it("no doctors: the empty state", async () => {
    server.use(mockApi.get("/v1/doctors", () => ({ items: [] })));
    openAs("/setup/doctors");
    expect(await screen.findByText("No doctors yet")).toBeInTheDocument();
  });

  it("a receptionist-only user is sent home, not shown the screen", async () => {
    server.use(mockApi.get("/v1/me", () => me({ roles: ["receptionist"], access: "active" })));
    const { router } = openAs("/setup/doctors");
    await screen.findByRole("heading", { name: "Dashboard" });
    expect(router.state.location.pathname).toBe("/dashboard");
  });
});

describe("/setup/doctors/:doctorId", () => {
  const serveDoctor = (doctor: () => DoctorDetail = () => DOCTOR) =>
    server.use(mockApi.get("/v1/doctors/{doctorId}", () => doctor()));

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
    const room = await screen.findByLabelText("Room");
    await userEvent.clear(room);
    await userEvent.type(room, "Room 4");
    await userEvent.selectOptions(screen.getByLabelText("Appointment length"), "20");
    await userEvent.click(
      screen.getAllByRole("button", { name: "Save changes" })[0] as HTMLElement,
    );
    await waitFor(() =>
      expect(body).toEqual({ expectedVersion: 5, room: "Room 4", slotMinutes: 20 }),
    );
  });

  it("warns about a block outside the clinic hours, and still saves the schedule", async () => {
    serveDoctor();
    let body: unknown;
    server.use(
      mockApi.patch("/v1/doctors/{doctorId}/schedule", ({ body: b }) => {
        body = b;
        return DOCTOR;
      }),
    );
    openAs(`/setup/doctors/${DOCTOR.id}`);
    // Saturday 10:00-20:00 is outside the clinic's hours (closed Saturdays), Monday 10-14 is inside
    expect(await screen.findByText(/fall outside the clinic's opening hours/)).toBeInTheDocument();
    expect(screen.getAllByText("Outside the clinic's opening hours")).toHaveLength(1);

    await userEvent.selectOptions(screen.getByLabelText("Monday, block 1: ends"), "15:00");
    await userEvent.click(
      screen.getAllByRole("button", { name: "Save changes" })[1] as HTMLElement,
    );
    await waitFor(() => expect(body).toBeDefined());
    expect(body).toEqual({
      expectedVersion: 5,
      blocks: [
        { weekday: 1, startsAt: "10:00", endsAt: "15:00" },
        { weekday: 6, startsAt: "10:00", endsAt: "20:00" },
      ],
    });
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
    expect(within(dialog).getByText(/your own doctor role/)).toBeInTheDocument();
    expect(within(dialog).getByText(/goes back to setup incomplete/)).toBeInTheDocument();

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
    const row = (await screen.findByText("Meera Joshi")).closest("tr") as HTMLElement;
    expect(within(row).getByText("+91 98765 43210")).toBeInTheDocument();
    expect(screen.getByText(/one active receptionist/)).toBeInTheDocument();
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
      within(dialog).getByText(/signed out of the clinic on their next request/),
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
