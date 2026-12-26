import type { CreateFollowUpRequest, FollowUp } from "@oneswasth/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openAs, startInEnglish } from "../../app";
import { mockApi } from "../../msw/http";
import { server } from "../../msw/server";
import { DETAIL, RAMESH } from "../patients/helpers";
import { DOCTOR, KULKARNI, MEERA, myQueue } from "../queue/helpers";
import { VISIT, VISIT_PATH } from "../visits/helpers";
import { COUGH, followUp, HERE, list, REVIEW, TODAY } from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

let ofPatient: FollowUp[];
let created: CreateFollowUpRequest[];
const PROFILE = `/patients/${RAMESH.id}`;

startInEnglish();
beforeEach(() => {
  ofPatient = [];
  created = [];
  server.use(
    mockApi.get("/v1/queues/mine", () => myQueue()),
    mockApi.get("/v1/follow-ups/mine", () => list([REVIEW, HERE])),
    mockApi.get("/v1/patients/{patientId}", () => DETAIL),
    mockApi.get("/v1/patients/{patientId}/visits", { items: [], clinicDate: TODAY }),
    mockApi.get("/v1/patients/{patientId}/follow-ups", ({ request }) => {
      const active = new URL(request.url).searchParams.get("status") === "active";
      const items = ofPatient.filter((f) => !active || f.status === "active");
      return { items, clinicDate: TODAY };
    }),
    mockApi.post("/v1/follow-ups", ({ body }) => {
      created.push(body as CreateFollowUpRequest);
      const saved = followUp(7, { dueDate: body.dueDate, dueState: "upcoming" });
      ofPatient = [saved];
      return saved;
    }),
  );
});

const button = (name: string | RegExp) => screen.findByRole("button", { name });
async function fillAndSave() {
  await waitFor(async () => expect(await button("Create follow-up")).toBeEnabled());
  await userEvent.click(await button("Create follow-up"));
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.change(dialog.getByLabelText(/^Due date/), { target: { value: "2027-01-08" } });
  await userEvent.click(dialog.getByRole("button", { name: "Save follow-up" }));
  await screen.findByText(/saved for 8 Jan 2027/);
}

describe("/my-follow-ups", () => {
  it("lists the doctor's own; booking and calling are reception's", async () => {
    openAs("/my-follow-ups", DOCTOR);
    expect(await screen.findByRole("link", { name: "Ramesh Patil" })).toBeInTheDocument();
    expect(screen.getByText("In clinic today")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit: Ramesh Patil" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Book|^Log call|^Add to queue/ })).toBeNull();
  });
});

describe("a row of /my-follow-ups", () => {
  it("says who it is, how they are reminded, and that they are in the room", async () => {
    const consulting = followUp(3, {
      patient: { ...REVIEW.patient, ageYears: 54, gender: "male" },
      resultingVisit: {
        id: VISIT.id,
        visitNumber: 2050,
        status: "consulting",
        clinicDate: TODAY,
      },
    });
    server.use(mockApi.get("/v1/follow-ups/mine", () => list([consulting])));
    openAs("/my-follow-ups", DOCTOR);
    expect(await screen.findByText("In consultation now")).toBeInTheDocument();
    expect(screen.getByText("54 yrs · M")).toBeInTheDocument();
    expect(screen.getByText("WhatsApp")).toBeInTheDocument();
    expect(screen.getByText(/^Follow-ups assigned to /)).toBeInTheDocument();
  });
});

describe("the Follow-ups tab of a profile", () => {
  it("creates one with the signed-in doctor", async () => {
    openAs(`${PROFILE}?tab=followUps`, DOCTOR);
    expect(await screen.findByText("No follow-ups yet")).toBeInTheDocument();
    await fillAndSave();
    expect(await screen.findByText("8 Jan 2027")).toBeInTheDocument();
    expect(created).toEqual([
      {
        id: expect.any(String),
        patientId: RAMESH.id,
        dueDate: "2027-01-08",
        reminderChannel: "sms",
        assignedDoctorId: KULKARNI,
      },
    ]);
  });

  it("a doctor takes one that nobody has", async () => {
    const bodies: unknown[] = [];
    ofPatient = [COUGH];
    server.use(
      mockApi.patch("/v1/follow-ups/{followUpId}", ({ body }) => {
        bodies.push(body);
        return COUGH;
      }),
    );
    openAs(`${PROFILE}?tab=followUps`, DOCTOR);
    await userEvent.click(await button(/^More actions/));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Assign to me" }));
    expect(await screen.findByText("Follow-up of Vikram Joshi is now yours")).toBeInTheDocument();
    expect(bodies).toEqual([{ expectedVersion: 2, assignedDoctorId: KULKARNI }]);
  });

  it("the overview shows the next one, and the tab counts those that are due", async () => {
    ofPatient = [REVIEW, followUp(8, { dueDate: "2027-02-01", dueState: "upcoming" })];
    openAs(PROFILE, DOCTOR);
    expect(await screen.findByRole("heading", { name: /Next follow-up/ })).toBeInTheDocument();
    expect(screen.getByText("BP and fasting sugar review")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Follow-ups/ })).toHaveTextContent("1 due");
  });
});

describe("the Follow-up card of a visit", () => {
  it("creates one from the visit, for the visit's doctor", async () => {
    server.use(
      mockApi.get("/v1/visits/{visitId}", () => ({
        ...VISIT,
        canAddNote: false,
        doctorId: MEERA,
        doctorName: "Dr. Meera Deshmukh",
      })),
    );
    openAs(VISIT_PATH, DOCTOR);
    expect(await screen.findByText("No follow-up created in this visit.")).toBeInTheDocument();
    await fillAndSave();
    expect(created[0]).toMatchObject({
      patientId: VISIT.patient.id,
      sourceVisitId: VISIT.id,
      assignedDoctorId: MEERA,
    });
  });

  it("a cancelled visit takes none", async () => {
    server.use(
      mockApi.get("/v1/visits/{visitId}", () => ({
        ...VISIT,
        status: "cancelled" as const,
        canAddNote: false,
      })),
    );
    openAs(VISIT_PATH, DOCTOR);
    expect(await screen.findByText("No follow-up created in this visit.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create follow-up" })).toBeNull();
  });
});
