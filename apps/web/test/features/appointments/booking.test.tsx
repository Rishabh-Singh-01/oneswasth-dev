import type { AppointmentDayResponse, DoctorSlotsResponse } from "@oneswasth/shared";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openAs, startInEnglish } from "../../app";
import { mockApi, problem } from "../../msw/http";
import { server } from "../../msw/server";
import { DETAIL, RAMESH } from "../patients/helpers";
import { KULKARNI, MEERA, RECEPTION } from "../queue/helpers";
import { appointment, at, day, quietBoard, RAMESH_BOOKED, SNEHAL, TODAY } from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

let current: AppointmentDayResponse;
let slots: DoctorSlotsResponse;
let booked: unknown[];
let slotsAsked: string[];

startInEnglish();
beforeEach(() => {
  current = day([SNEHAL]);
  slots = { date: TODAY, slotMinutes: 15, slots: [at("11:30"), at("11:45"), at("17:00")] };
  booked = [];
  slotsAsked = [];
  server.use(
    mockApi.get("/v1/queues/today", () => quietBoard()),
    mockApi.get("/v1/appointments", () => current),
    mockApi.post("/v1/patients/search", () => ({ items: [RAMESH] })),
    mockApi.get("/v1/patients/{patientId}", () => DETAIL),
    mockApi.get("/v1/doctors/{doctorId}/slots", ({ request }) => {
      const url = new URL(request.url);
      slotsAsked.push(`${url.pathname.split("/").at(-2)} ${url.searchParams.get("date")}`);
      return slots;
    }),
    mockApi.post("/v1/appointments", ({ body }) => {
      booked.push(body);
      return RAMESH_BOOKED;
    }),
  );
});

const openBooking = async () => {
  await userEvent.click(await screen.findByRole("button", { name: "New appointment" }));
  const dialog = within(await screen.findByRole("dialog"));
  await userEvent.click(dialog.getByRole("searchbox", { name: /^Patient/ }));
  await userEvent.click(await dialog.findByRole("button", { name: /Ramesh Patil/ }));
  return dialog;
};
const submit = (dialog: ReturnType<typeof within>) =>
  userEvent.click(dialog.getByRole("button", { name: "Book appointment" }));

describe("New appointment", () => {
  it("books a free slot for a patient", async () => {
    openAs("/appointments", RECEPTION);
    const dialog = await openBooking();
    await userEvent.selectOptions(dialog.getByLabelText(/^Doctor/), KULKARNI);
    await userEvent.click(await dialog.findByRole("radio", { name: "11:45 am" }));
    await userEvent.type(dialog.getByLabelText(/^Reason/), "Follow-up");
    await submit(dialog);
    expect(
      await screen.findByText("Appointment of Ramesh Patil booked for 11:45 am"),
    ).toBeInTheDocument();
    expect(booked).toEqual([
      {
        id: expect.any(String),
        patientId: RAMESH.id,
        doctorId: KULKARNI,
        startsAt: at("11:45"),
        reason: "Follow-up",
      },
    ]);
  });

  it("says what is missing instead of sending it", async () => {
    openAs("/appointments", RECEPTION);
    const dialog = await openBooking();
    await submit(dialog);
    expect(dialog.getByText("Choose a doctor.")).toBeInTheDocument();
    await userEvent.selectOptions(dialog.getByLabelText(/^Doctor/), KULKARNI);
    expect(await dialog.findByText("Choose a time.")).toBeInTheDocument();
    expect(booked).toEqual([]);
  });

  it("shows the whole form at once, and asks for the patient like for the rest", async () => {
    openAs(`/appointments?doctor=${KULKARNI}`, RECEPTION);
    await userEvent.click(await screen.findByRole("button", { name: "New appointment" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("searchbox", { name: /^Patient/ })).toHaveFocus();
    await userEvent.click(await dialog.findByRole("radio", { name: "11:45 am" }));
    await submit(dialog);
    expect(dialog.getByText("Choose a patient.")).toBeInTheDocument();
    expect(booked).toEqual([]);
    await userEvent.click(dialog.getByRole("searchbox", { name: /^Patient/ }));
    await userEvent.click(await dialog.findByRole("button", { name: /Ramesh Patil/ }));
    await submit(dialog);
    await waitFor(() =>
      expect(booked).toMatchObject([{ patientId: RAMESH.id, startsAt: at("11:45") }]),
    );
  });

  it("Escape closes the matches first, then the dialog; Enter does not send the form", async () => {
    openAs("/appointments", RECEPTION);
    await userEvent.click(await screen.findByRole("button", { name: "New appointment" }));
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.keyboard("Ram{Enter}");
    expect(await dialog.findByRole("button", { name: /Ramesh Patil/ })).toBeInTheDocument();
    expect(dialog.queryByText("Choose a patient.")).toBeNull();
    await userEvent.keyboard("{Escape}");
    expect(dialog.queryByRole("button", { name: /Ramesh Patil/ })).toBeNull();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("keeps everything but the time when the slot has just been taken", async () => {
    let refused = false;
    server.use(
      mockApi.post("/v1/appointments", ({ body }) => {
        if (refused) {
          booked.push(body);
          return RAMESH_BOOKED;
        }
        refused = true;
        slots = { ...slots, slots: [at("11:30"), at("17:00")] };
        return problem("slot_unavailable", 409);
      }),
    );
    openAs(`/appointments?doctor=${KULKARNI}`, RECEPTION);
    const dialog = await openBooking();
    await userEvent.type(dialog.getByLabelText(/^Reason/), "Follow-up");
    await userEvent.click(await dialog.findByRole("radio", { name: "11:45 am" }));
    await submit(dialog);
    expect(
      await dialog.findByText("That time is no longer free. Choose another one."),
    ).toBeInTheDocument();
    await waitFor(() => expect(dialog.queryByRole("radio", { name: "11:45 am" })).toBeNull());
    expect(
      dialog.getByText("11:45 am is no longer free. Choose another time."),
    ).toBeInTheDocument();
    expect(dialog.getByLabelText(/^Reason/)).toHaveValue("Follow-up");
    await userEvent.click(dialog.getByRole("radio", { name: "5:00 pm" }));
    expect(dialog.queryByText("That time is no longer free. Choose another one.")).toBeNull();
    await submit(dialog);
    await waitFor(() => expect(booked).toMatchObject([{ startsAt: at("17:00") }]));
  });

  it.each([
    ["clinic_closed", "The clinic is closed on this day."],
    ["doctor_off", "The doctor doesn't work on this day."],
    ["doctor_absent", "The doctor is absent today."],
    ["full", "No free slot is left on this day."],
  ] as const)("says why there is no slot: %s", async (reason, message) => {
    slots = { ...slots, slots: [], reason };
    openAs(`/appointments?doctor=${KULKARNI}`, RECEPTION);
    expect(await (await openBooking()).findByText(message)).toBeInTheDocument();
  });

  it("registers someone new and comes back to the booking with them", async () => {
    const { router } = openAs(`/appointments?doctor=${MEERA}`, RECEPTION);
    await userEvent.click(await screen.findByRole("button", { name: "New appointment" }));
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.type(dialog.getByRole("searchbox", { name: /^Patient/ }), "Ram");
    const link = await dialog.findByRole("link", { name: "Register patient" });
    const { searchParams } = new URL(link.getAttribute("href") ?? "", "http://app");
    expect(Object.fromEntries(searchParams)).toEqual({
      for: "appointment",
      date: TODAY,
      doctor: MEERA,
    });
    await userEvent.click(link);
    await waitFor(() => expect(router.state.location.pathname).toBe("/patients/new"));
  });

  it("opens with the patient who was just registered, and closing forgets them", async () => {
    const { router } = openAs(`/appointments?doctor=${MEERA}&book=${RAMESH.id}`, RECEPTION);
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Ramesh Patil")).toBeInTheDocument();
    expect(dialog.getByLabelText(/^Doctor/)).toHaveValue(MEERA);
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(router.state.location.search).toBe(`?doctor=${MEERA}`);
  });

  it("rebooks a no-show with the same patient, doctor and reason", async () => {
    current = day([{ ...SNEHAL, status: "no_show" }]);
    openAs("/appointments?tab=closed", RECEPTION);
    await userEvent.click(await screen.findByRole("button", { name: "Rebook: Snehal Joshi" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Snehal Joshi")).toBeInTheDocument();
    expect(dialog.getByLabelText(/^Doctor/)).toHaveValue(KULKARNI);
    expect(dialog.getByLabelText(/^Reason/)).toHaveValue("Migraine follow-up");
  });
});

describe("Reschedule", () => {
  const patched: unknown[] = [];
  beforeEach(() => {
    patched.length = 0;
    server.use(
      mockApi.patch("/v1/appointments/{appointmentId}", ({ body }) => {
        patched.push(body);
        return { ...SNEHAL, ...(body as object), version: 2 } as typeof SNEHAL;
      }),
    );
  });
  const open = async (name = "Snehal Joshi") => {
    await userEvent.click(await screen.findByRole("button", { name: `Reschedule: ${name}` }));
    return within(await screen.findByRole("dialog"));
  };
  const save = (dialog: ReturnType<typeof within>) =>
    userEvent.click(dialog.getByRole("button", { name: "Save changes" }));

  it("moves the appointment to another free slot", async () => {
    openAs("/appointments", RECEPTION);
    const dialog = await open();
    await userEvent.click(await dialog.findByRole("radio", { name: "5:00 pm" }));
    await save(dialog);
    expect(
      await screen.findByText("Appointment of Snehal Joshi moved to 25 Dec 2026, 5:00 pm"),
    ).toBeInTheDocument();
    expect(patched).toEqual([{ expectedVersion: 1, doctorId: KULKARNI, startsAt: at("17:00") }]);
  });

  it("changes only the reason, or clears it, without a new time", async () => {
    openAs("/appointments", RECEPTION);
    const dialog = await open();
    await save(dialog);
    expect(dialog.getByText("Choose a new time, or change the reason.")).toBeInTheDocument();
    await userEvent.clear(dialog.getByLabelText(/^Reason/));
    await save(dialog);
    expect(await screen.findByText("Appointment of Snehal Joshi saved")).toBeInTheDocument();
    expect(patched).toEqual([{ expectedVersion: 1, reason: null }]);
  });

  it("needs a time for another doctor", async () => {
    openAs("/appointments", RECEPTION);
    const dialog = await open();
    await userEvent.selectOptions(dialog.getByLabelText(/^Doctor/), MEERA);
    await save(dialog);
    expect(await dialog.findByText("Choose the new time.")).toBeInTheDocument();
    expect(slotsAsked).toContain(`${MEERA} ${TODAY}`);
    expect(patched).toEqual([]);
  });

  it("does not preselect a doctor who was deactivated", async () => {
    current = day([appointment(9, "Asha More", { doctorId: RAMESH.id, doctorName: "Dr. Gone" })]);
    openAs("/appointments", RECEPTION);
    const dialog = await open("Asha More");
    expect(dialog.getByLabelText(/^Doctor/)).toHaveValue("");
    expect(slotsAsked).toEqual([]);
  });
});
