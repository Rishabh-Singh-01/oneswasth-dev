import type { AppointmentPeriod } from "@oneswasth/shared";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openAs, startInEnglish } from "../../app";
import { mockApi } from "../../msw/http";
import { server } from "../../msw/server";
import { DOCTOR, myQueue, RECEPTION } from "../queue/helpers";
import { appointment, at, mine, SNEHAL } from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

const LATER = appointment(6, "Asha More", {
  clinicDate: "2027-01-02",
  startsAt: at("09:00", "2027-01-02"),
  attentionReason: "doctor_on_leave",
});

startInEnglish();
beforeEach(() => {
  server.use(
    mockApi.get("/v1/queues/mine", () => myQueue()),
    mockApi.get("/v1/appointments/mine", ({ request }) => {
      const when = new URL(request.url).searchParams.get("when") as AppointmentPeriod;
      const counts = { todayCount: 1, upcomingCount: 1, flaggedCount: 1 };
      return mine({ today: [SNEHAL], upcoming: [LATER], past: [] }[when], counts);
    }),
  );
});

describe("/my-appointments", () => {
  it("shows today's, view only", async () => {
    openAs("/my-appointments", DOCTOR);
    expect(await screen.findByRole("link", { name: "Snehal Joshi" })).toBeInTheDocument();
    expect(screen.getByText("View only")).toBeInTheDocument();
    expect(screen.getByText("Today · 11:15 am")).toBeInTheDocument();
    expect(screen.queryByText(/affected by a change/)).toBeNull(); // that is on Upcoming
    const main = within(screen.getByRole("main"));
    expect(main.queryByRole("button", { name: /Reschedule|Confirm arrival|More/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Open profile: Snehal Joshi" })).toBeInTheDocument();
  });

  it("goes through upcoming, with the flagged ones named, and past", async () => {
    openAs("/my-appointments", DOCTOR);
    await userEvent.click(await screen.findByRole("link", { name: /^Upcoming/ }));
    expect(await screen.findByText("Sat 2 Jan 2027 · 9:00 am")).toBeInTheDocument();
    expect(screen.getByText("Doctor on leave")).toBeInTheDocument();
    expect(
      screen.getByText("1 appointment is affected by a change of schedule, a holiday or leave"),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: /^Past/ }));
    expect(await screen.findByText("No past appointments")).toBeInTheDocument();
  });

  it("is the doctor's page, and /appointments is reception's", async () => {
    const { router } = openAs("/my-appointments", RECEPTION);
    await screen.findByRole("heading", { name: "Dashboard" });
    expect(router.state.location.pathname).toBe("/dashboard");
  });
});
