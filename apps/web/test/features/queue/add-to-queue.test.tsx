import type { CreateVisitRequest, FollowUp, QueueBoard } from "@oneswasth/shared";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openAs, startInEnglish } from "../../app";
import { mockApi, problem } from "../../msw/http";
import { server } from "../../msw/server";
import { followUp, REVIEW, TODAY } from "../follow-ups/helpers";
import { DETAIL, LIKELY, RAMESH } from "../patients/helpers";
import { board, CLOSURE, doctor, expected, KULKARNI, MEERA, RECEPTION, visit } from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

let current: QueueBoard;
let created: CreateVisitRequest[];
const ofRamesh = {
  patient: { id: RAMESH.id, patientNumber: RAMESH.patientNumber, fullName: RAMESH.fullName },
};

startInEnglish();
beforeEach(() => {
  current = board();
  created = [];
  server.use(
    mockApi.get("/v1/queues/today", () => current),
    mockApi.post("/v1/patients/search", () => ({ items: [RAMESH] })),
    mockApi.get("/v1/patients/count", () => ({ count: 1 })),
    mockApi.get("/v1/patient-corrections", () => ({ items: [] })),
    mockApi.get("/v1/patients/{patientId}", () => DETAIL),
    mockApi.post("/v1/visits", ({ body }) => {
      const asked = body as CreateVisitRequest;
      created.push(asked);
      return visit(9, RAMESH.fullName, {
        ...ofRamesh,
        id: asked.id,
        status: asked.addToQueue ? "waiting" : "registered",
      });
    }),
  );
});

const click = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("button", { name }));
const openDialog = async () => {
  await click("Use this patient: Ramesh Patil");
  return within(await screen.findByRole("dialog"));
};

describe("/queue/add", () => {
  it("adds a known patient to a doctor's queue and goes back to it", async () => {
    const { router } = openAs("/queue/add", RECEPTION);
    const dialog = await openDialog();
    await userEvent.selectOptions(dialog.getByLabelText(/^Doctor/), KULKARNI);
    await userEvent.type(dialog.getByLabelText(/^Reason for visit/), "Fever");
    await userEvent.click(dialog.getAllByRole("button", { name: "Add to queue" }).at(-1) as never);
    expect(
      await screen.findByText("Ramesh Patil added to the queue of Dr. Rajesh Kulkarni"),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/queue");
    expect(created).toEqual([
      {
        id: expect.any(String),
        patientId: RAMESH.id,
        doctorId: KULKARNI,
        reason: "Fever",
        addToQueue: true,
      },
    ]);
  });

  it("Not yet records the arrival only, and needs no doctor", async () => {
    openAs("/queue/add", RECEPTION);
    const dialog = await openDialog();
    await userEvent.click(dialog.getByRole("button", { name: "Not yet" }));
    await userEvent.click(dialog.getByRole("button", { name: "Record arrival" }));
    expect(await screen.findByText("Arrival of Ramesh Patil recorded")).toBeInTheDocument();
    expect(created[0]).toEqual({
      id: expect.any(String),
      patientId: RAMESH.id,
      addToQueue: false,
    });
  });

  it("asks how a visit left open on an earlier day ended", async () => {
    const old = visit(5, RAMESH.fullName, { ...ofRamesh, clinicDate: "2026-12-24", version: 4 });
    current = board({ doctors: [doctor()], earlier: [old] });
    openAs("/queue/add", RECEPTION);
    const dialog = await openDialog();
    expect(dialog.getByText(/visit of 24 Dec 2026 is still open/)).toBeInTheDocument();
    // The only doctor is chosen already.
    expect(dialog.getByLabelText(/^Doctor/)).toHaveValue(KULKARNI);
    const submit = () =>
      userEvent.click(dialog.getAllByRole("button", { name: "Add to queue" }).at(-1) as never);
    await submit();
    expect(dialog.getByText("Say how the earlier visit ended.")).toBeInTheDocument();
    expect(created).toEqual([]);
    await userEvent.click(dialog.getByRole("radio", { name: /^Completed/ }));
    await submit();
    await waitFor(() =>
      expect(created[0]?.resolveEarlier).toEqual({
        visitId: old.id,
        expectedVersion: 4,
        to: "completed",
      }),
    );
  });

  describe("a patient who was asked to come back", () => {
    const serve = (items: FollowUp[]) =>
      server.use(mockApi.get("/v1/patients/{patientId}/follow-ups", { items, clinicDate: TODAY }));
    const add = async (dialog: Awaited<ReturnType<typeof openDialog>>) => {
      await userEvent.selectOptions(dialog.getByLabelText(/^Doctor/), KULKARNI);
      await userEvent.click(
        dialog.getAllByRole("button", { name: "Add to queue" }).at(-1) as never,
      );
      await waitFor(() => expect(created).toHaveLength(1));
    };
    const LATER = followUp(8, {
      dueDate: "2027-02-01",
      dueState: "upcoming",
      instructions: "Thyroid dose review",
    });

    it("one that is due is ticked, one for later is not", async () => {
      serve([REVIEW, LATER]);
      openAs("/queue/add", RECEPTION);
      const dialog = await openDialog();
      expect(await dialog.findByRole("checkbox", { name: /BP and fasting/ })).toBeChecked();
      expect(dialog.getByRole("checkbox", { name: /Thyroid/ })).not.toBeChecked();
      await userEvent.click(dialog.getByRole("checkbox", { name: /Thyroid/ }));
      await add(dialog);
      expect(created[0]?.followUps).toEqual([
        { id: REVIEW.id, expectedVersion: 2 },
        { id: LATER.id, expectedVersion: 2 },
      ]);
    });

    it("sends nothing when they came for something else", async () => {
      serve([REVIEW]);
      openAs("/queue/add", RECEPTION);
      const dialog = await openDialog();
      await userEvent.click(await dialog.findByRole("checkbox", { name: /BP and fasting/ }));
      await add(dialog);
      expect(created[0]).not.toHaveProperty("followUps");
    });

    it("is not asked about one that was booked as the appointment they came for", async () => {
      const appointment = expected({ patientId: RAMESH.id });
      current = board({ expected: [appointment] });
      const { id, startsAt } = appointment;
      serve([{ ...REVIEW, appointment: { id, startsAt, status: "scheduled" } }]);
      openAs("/queue/add", RECEPTION);
      const dialog = await openDialog();
      await userEvent.click(await dialog.findByRole("radio", { name: /^No, something else/ }));
      expect(dialog.getByRole("checkbox", { name: /BP and fasting/ })).toBeInTheDocument();
      await userEvent.click(dialog.getByRole("radio", { name: /^Yes/ }));
      expect(dialog.queryByRole("checkbox")).toBeNull();
    });

    it("can still be added when the follow-ups cannot be read", async () => {
      server.use(
        mockApi.get("/v1/patients/{patientId}/follow-ups", () => problem("internal_error", 500)),
      );
      openAs("/queue/add", RECEPTION);
      const dialog = await openDialog();
      await dialog.findByLabelText(/^Doctor/);
      await add(dialog);
      expect(dialog.queryByRole("checkbox")).toBeNull();
    });
  });

  it("a closed day blocks adding until it is reopened, right in the dialog", async () => {
    current = board({ closure: CLOSURE });
    server.use(
      mockApi.post("/v1/clinic-day/reopen", () => {
        current = board();
        return CLOSURE;
      }),
    );
    openAs("/queue/add", RECEPTION);
    const dialog = await openDialog();
    const submit = () => dialog.getAllByRole("button", { name: "Add to queue" }).at(-1);
    expect(submit()).toBeDisabled();
    await userEvent.click(dialog.getByRole("button", { name: "Reopen day" }));
    await waitFor(() => expect(submit()).toBeEnabled());
  });

  it("the reason for a refusal shows in the dialog, and a retry sends the same id", async () => {
    current = board({ doctors: [doctor()] });
    let refuse = true;
    server.use(
      mockApi.post("/v1/visits", ({ body }) => {
        created.push(body as CreateVisitRequest);
        return refuse ? problem("doctor_unavailable", 409) : visit(9, "Ramesh Patil");
      }),
    );
    openAs("/queue/add", RECEPTION);
    const dialog = await openDialog();
    const submit = () =>
      userEvent.click(dialog.getAllByRole("button", { name: "Add to queue" }).at(-1) as never);
    await submit();
    expect(await dialog.findByText("The doctor is not available.")).toBeInTheDocument();
    refuse = false;
    await submit();
    await waitFor(() => expect(created).toHaveLength(2));
    expect(created[1]?.id).toBe(created[0]?.id);
  });

  it("someone already in a queue shows where they are instead", async () => {
    current = board({ doctors: [doctor({ waiting: [visit(9, "Ramesh Patil", ofRamesh)] })] });
    openAs("/queue/add", RECEPTION);
    expect(await screen.findByText("Waiting")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Use this patient/ })).toBeNull();
  });
});

describe("someone who has an appointment today", () => {
  const BOOKED = expected({ patientId: RAMESH.id });
  const add = async (dialog: Awaited<ReturnType<typeof openDialog>>) =>
    userEvent.click(dialog.getAllByRole("button", { name: "Add to queue" }).at(-1) as never);

  it("yes, preselected with its doctor: the visit is linked to the appointment", async () => {
    current = board({ expected: [BOOKED] });
    openAs("/queue/add", RECEPTION);
    const dialog = await openDialog();
    expect(
      dialog.getByText("Has an appointment at 10:45 am with Dr. Meera Deshmukh"),
    ).toBeInTheDocument();
    expect(dialog.getByRole("radio", { name: /^Yes/ })).toBeChecked();
    expect(dialog.getByLabelText(/^Doctor/)).toHaveValue(MEERA);
    await add(dialog);
    await waitFor(() =>
      expect(created[0]).toMatchObject({
        doctorId: MEERA,
        appointment: { id: BOOKED.id, expectedVersion: 3 },
      }),
    );
  });

  it("no, something else: a walk-in, and the appointment is left alone", async () => {
    current = board({ expected: [BOOKED] });
    openAs("/queue/add", RECEPTION);
    const dialog = await openDialog();
    await userEvent.click(dialog.getByRole("radio", { name: /^No, something else/ }));
    await userEvent.selectOptions(dialog.getByLabelText(/^Doctor/), KULKARNI);
    await add(dialog);
    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0]).toMatchObject({ doctorId: KULKARNI });
    expect(created[0]?.appointment).toBeUndefined();
  });

  it("two appointments: asks which one, and takes that doctor", async () => {
    const second = expected({
      id: "00000000-0000-7000-8000-000000000702",
      patientId: RAMESH.id,
      doctorId: KULKARNI,
      doctorName: "Dr. Rajesh Kulkarni",
      startsAt: "2026-12-25T06:30:00.000Z",
    });
    current = board({ expected: [BOOKED, second] });
    openAs("/queue/add", RECEPTION);
    const dialog = await openDialog();
    expect(dialog.getByText("Has 2 appointments today")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("radio", { name: /12:00 pm with Dr. Rajesh Kulkarni/ }));
    expect(dialog.getByLabelText(/^Doctor/)).toHaveValue(KULKARNI);
    await add(dialog);
    await waitFor(() => expect(created[0]?.appointment?.id).toBe(second.id));
  });

  it("does not ask about someone else's appointment", async () => {
    current = board({ expected: [expected()] });
    openAs("/queue/add", RECEPTION);
    const dialog = await openDialog();
    expect(dialog.queryByText("Did they come for it?")).toBeNull();
  });
});

describe("registering someone for an appointment", () => {
  const registered = { ...DETAIL, id: MEERA, fullName: "Tanvi Kale", patientNumber: 1058 };

  it("suggests no visit today, and goes on to the booking", async () => {
    server.use(
      mockApi.post("/v1/patients/find-duplicates", () => ({ items: [] })),
      mockApi.post("/v1/patients", () => registered),
    );
    openAs(`/patients/new?for=appointment&date=2026-12-28&doctor=${KULKARNI}`, RECEPTION);
    await userEvent.type(await screen.findByLabelText(/^Full name/), "Tanvi Kale");
    await click("Register patient");
    const next = await screen.findByRole("link", { name: "Book appointment" });
    expect(next).toHaveAttribute(
      "href",
      `/appointments?date=2026-12-28&doctor=${KULKARNI}&book=${registered.id}`,
    );
    expect(created).toEqual([]);
  });
});

describe("today's visit in the registration", () => {
  const registered = { ...DETAIL, id: MEERA, fullName: "Tanvi Kale", patientNumber: 1058 };
  beforeEach(() => {
    server.use(
      mockApi.post("/v1/patients/find-duplicates", () => ({ items: [] })),
      mockApi.post("/v1/patients", () => registered),
    );
  });
  const fill = async () => userEvent.type(await screen.findByLabelText(/^Full name/), "Tanvi Kale");

  it("needs a doctor, then registers and queues in one go", async () => {
    openAs("/patients/new", RECEPTION);
    await fill();
    await screen.findByLabelText(/^Doctor/);
    server.use(
      mockApi.post("/v1/visits", ({ body }) => {
        const asked = body as CreateVisitRequest;
        created.push(asked);
        const added = visit(9, "Tanvi Kale", { id: asked.id });
        const [first, ...others] = current.doctors;
        if (first) {
          current = {
            ...current,
            doctors: [{ ...first, waiting: [...first.waiting, added] }, ...others],
          };
        }
        return added;
      }),
    );
    await click("Register and add to queue");
    expect(await screen.findByText("Choose a doctor.")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(/^Doctor/), KULKARNI);
    await click("Register and add to queue");
    expect(await screen.findByText("Tanvi Kale is registered as PAT-1058")).toBeInTheDocument();
    expect(
      await screen.findByText("Added to the queue of Dr. Rajesh Kulkarni at #4 (visit VIS-1009)."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View queue" })).toHaveAttribute("href", "/queue");
    expect(created[0]).toMatchObject({ patientId: registered.id, doctorId: KULKARNI });
  });

  it("Not yet: registers and records the arrival, without a doctor", async () => {
    openAs("/patients/new", RECEPTION);
    await fill();
    await click("Not yet");
    await click("Register and record arrival");
    expect(await screen.findByText(/^The arrival is recorded/)).toBeInTheDocument();
    expect(created[0]).toMatchObject({ patientId: registered.id, addToQueue: false });
  });

  it("no visit today: only the patient is saved", async () => {
    openAs("/patients/new", RECEPTION);
    await fill();
    await click("No visit today");
    await click("Register patient");
    await screen.findByText(/is registered as/);
    expect(created).toEqual([]);
  });

  it("the visit fails: the patient is saved, and only the visit is retried, with the same id", async () => {
    current = board({ doctors: [doctor()] });
    let refuse = true;
    server.use(
      mockApi.post("/v1/visits", ({ body }) => {
        created.push(body as CreateVisitRequest);
        return refuse ? problem("internal_error", 500) : visit(9, "Tanvi Kale");
      }),
    );
    openAs("/patients/new", RECEPTION);
    await fill();
    await screen.findByLabelText(/^Doctor/);
    await click("Register and add to queue");
    expect(
      await screen.findByText("The patient is saved, but today's visit is not"),
    ).toBeInTheDocument();
    refuse = false;
    await click("Retry");
    expect(await screen.findByText(/^Added to the queue of/)).toBeInTheDocument();
    expect(created[1]).toEqual(created[0]);
  });

  it("a duplicate match can be used instead of registering", async () => {
    server.use(mockApi.post("/v1/patients/find-duplicates", () => ({ items: [LIKELY] })));
    openAs("/patients/new", RECEPTION);
    await fill();
    await click("Use this patient: Ramesh Patil");
    expect(
      await screen.findByRole("dialog", { name: "Add Ramesh Patil to a queue" }),
    ).toBeInTheDocument();
  });
});
