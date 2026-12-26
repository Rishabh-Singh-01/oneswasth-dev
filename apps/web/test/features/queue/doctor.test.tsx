import type { MyQueueResponse } from "@oneswasth/shared";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openAs, startInEnglish } from "../../app";
import { mockApi } from "../../msw/http";
import { server } from "../../msw/server";
import { ANJALI, DOCTOR, KULKARNI, MOHAN, myQueue, RECEPTION, SUNITA } from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

let current: MyQueueResponse;
let sent: unknown[];

startInEnglish();
beforeEach(() => {
  current = { ...myQueue({ consulting: SUNITA, waiting: [ANJALI, MOHAN], completedCount: 2 }) };
  sent = [];
  server.use(
    mockApi.get("/v1/queues/mine", () => current),
    mockApi.get("/v1/patients/{patientId}/visits", () => ({ items: [], clinicDate: "2026-12-25" })),
  );
});

describe("/my-queue", () => {
  it("puts the current patient first, then who is next", async () => {
    current = {
      ...current,
      averageConsultMin: 12,
      nextAppointment: { startsAt: "2026-12-25T05:30:00.000Z", patientName: "Deepak Sawant" },
    };
    openAs("/my-queue", DOCTOR);
    const now = await screen.findByRole("region", { name: "Sunita Deshmukh" });
    expect(within(now).getByText("Fever for 3 days")).toBeInTheDocument();
    const next = screen.getByText("Next appointment").closest("dl") as HTMLElement;
    expect(next).toHaveTextContent("11:00 am");
    expect(next).toHaveTextContent("Deepak Sawant");
    expect(within(now).getByText("40 yrs · Female · PAT-1001")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Waiting (2)" })).toBeInTheDocument();
    expect(screen.getByText("Available", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View profile: Mohan Verma" })).toHaveAttribute(
      "href",
      `/patients/${MOHAN.patient.id}`,
    );
    expect(screen.getByText("12 min")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^My queue ?2$/ })).toBeInTheDocument();
    // The order is reception's.
    expect(screen.queryByRole("button", { name: /Move|Reassign|Cancel/ })).toBeNull();
  });

  it("completes the visit, then calls the next; a doctor gets no Undo", async () => {
    server.use(
      mockApi.post("/v1/visits/{visitId}/complete", ({ body }) => {
        sent.push(body);
        current = myQueue({ waiting: [ANJALI, MOHAN], completedCount: 3 });
        return { ...SUNITA, status: "completed" as const };
      }),
      mockApi.post("/v1/visits/{visitId}/start-consulting", ({ body }) => {
        sent.push(body);
        current = myQueue({ consulting: { ...ANJALI, status: "consulting" }, waiting: [MOHAN] });
        return { ...ANJALI, status: "consulting" as const, version: 2 };
      }),
    );
    openAs("/my-queue", DOCTOR);
    await userEvent.click(await screen.findByRole("button", { name: "Mark completed" }));
    expect(await screen.findByText("Visit of Sunita Deshmukh completed")).toBeInTheDocument();
    expect(await screen.findByText("No one in consultation")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Mark consulting: Anjali Deshpande" }),
    );
    expect(await screen.findByRole("region", { name: "Anjali Deshpande" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(sent).toEqual([
      { expectedVersion: 1 },
      { expectedVersion: 1, expectedConsultingVisitId: null },
    ]);
  });

  it("is for doctors only", async () => {
    const { router } = openAs("/my-queue", RECEPTION);
    await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard"));
  });
});

describe("/my-availability", () => {
  it("applies a choice at once and shows the week the owner has set", async () => {
    server.use(
      mockApi.get("/v1/doctors/{doctorId}", () => ({
        id: KULKARNI,
        fullName: "Dr. Rajesh Kulkarni",
        roles: ["doctor" as const],
        status: "active" as const,
        slotMinutes: 15,
        weeklyBlockCount: 1,
        blocks: [{ weekday: 1, startsAt: "10:00", endsAt: "13:00" }],
        appointmentsNext7Days: 0,
        version: 1,
      })),
      mockApi.get("/v1/doctors/{doctorId}/date-exceptions", () => ({
        items: [
          { id: MOHAN.id, date: "2027-01-04", kind: "unavailable" as const, note: "Conference" },
        ],
      })),
      mockApi.get("/v1/clinic/hours", () => ({
        weekly: [{ weekday: 1, opensAt: "09:00", closesAt: "18:00" }],
        hoursVersion: 1,
      })),
      mockApi.post("/v1/doctors/{doctorId}/availability", ({ body }) => {
        sent.push(body);
        current = myQueue({
          availability: {
            doctorId: KULKARNI,
            status: "delayed",
            updatedAt: "2026-12-25T04:58:00.000Z",
          },
        });
        return current.queue.availability;
      }),
    );
    openAs("/my-availability", DOCTOR);
    expect(await screen.findByRole("radio", { name: /^Available/ })).toBeChecked();
    expect(await screen.findByRole("button", { name: /Monday/ })).toBeInTheDocument();
    expect(await screen.findByText("4 Jan 2027 (Mon) — Conference")).toBeInTheDocument();
    expect(screen.getByText("On leave")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a day" })).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: /^Delayed/ }));
    await waitFor(() => expect(screen.getByRole("radio", { name: /^Delayed/ })).toBeChecked());
    expect(screen.getByText("Updated 10:28 am")).toBeInTheDocument();
    expect(sent).toEqual([{ status: "delayed", expectedStatus: "available" }]);
  });
});
