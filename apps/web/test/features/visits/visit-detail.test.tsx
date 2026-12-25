import type { AddNoteRequest, VisitDetail } from "@oneswasth/shared";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openAs, startInEnglish } from "../../app";
import { mockApi, problem } from "../../msw/http";
import { server } from "../../msw/server";
import { DOCTOR, RECEPTION } from "../queue/helpers";
import { note, VISIT, VISIT_PATH } from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

let current: VisitDetail;
let sent: AddNoteRequest[];
let reads: number;

startInEnglish();
beforeEach(() => {
  current = VISIT;
  sent = [];
  reads = 0;
  server.use(
    mockApi.get("/v1/visits/{visitId}", () => {
      reads += 1;
      return current;
    }),
    mockApi.post("/v1/visits/{visitId}/notes", ({ body }) => {
      sent.push(body);
      const saved = note(current.notes.length + 1, body.body, body.id);
      current = { ...current, notes: [...current.notes, saved] };
      return saved;
    }),
    mockApi.get("/v1/patients/{patientId}/visits", () => ({ items: [], clinicDate: "2026-12-25" })),
  );
});

const box = (name = "Note") => screen.findByRole("textbox", { name });
/** A colleague changed something: the app reads the visit again. */
async function refetch(supabase: ReturnType<typeof openAs>["supabase"]) {
  const before = reads;
  act(() => supabase.live.signal?.());
  await waitFor(() => expect(reads).toBeGreaterThan(before));
}

describe("the visit's doctor", () => {
  it("sees the facts and writes the first note; it is shown once the API has saved it", async () => {
    openAs(VISIT_PATH, DOCTOR);
    expect(await screen.findByRole("heading", { level: 1, name: "Visit VIS-1001" })).toBeVisible();
    const facts = screen.getByRole("region", { name: "Visit facts" });
    expect(within(facts).getByText("Dr. Rajesh Kulkarni")).toBeInTheDocument();
    expect(within(facts).getByText("10:20 am")).toBeInTheDocument(); // consulting since
    expect(within(facts).getByText("Fever for 3 days")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the patient's visits" })).toHaveAttribute(
      "href",
      `/patients/${VISIT.patient.id}?tab=visits`,
    );

    expect(screen.getByText(/40 yrs · F · 25 Dec 2026, /)).toBeInTheDocument();

    const save = screen.getByRole("button", { name: "Save note" });
    expect(save).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Add amendment" })).toBeNull();
    await userEvent.type(await box(), "Viral fever.{Enter}Rest.");
    await userEvent.click(save);
    const entry = await screen.findByRole("article");
    expect(within(entry).getByText("Original")).toBeInTheDocument();
    expect(within(entry).getByText(/Viral fever\.\s+Rest\./)).toBeInTheDocument();
    expect(await screen.findByText("Note saved")).toBeInTheDocument();
    expect(sent.map((s) => s.body)).toEqual(["Viral fever.\nRest."]);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("adds an amendment below the original, also after completion", async () => {
    current = { ...VISIT, status: "completed", notes: [note(1, "Viral fever")] };
    openAs(VISIT_PATH, DOCTOR);
    await userEvent.click(await screen.findByRole("button", { name: "Add amendment" }));
    expect(await box("Amendment")).toHaveFocus();
    await userEvent.type(await box("Amendment"), "Blood test advised");
    await userEvent.click(screen.getByRole("button", { name: "Save amendment" }));
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(2));
    const [original, amendment] = screen.getAllByRole("article");
    expect(original).toHaveTextContent("Viral fever");
    expect(amendment).toHaveTextContent(/Amendment.*Blood test advised/);
  });

  it("may complete the visit, and is asked in their own words", async () => {
    openAs(VISIT_PATH, DOCTOR);
    await userEvent.click(await screen.findByRole("button", { name: "Mark completed" }));
    const dialog = await screen.findByRole("dialog", { name: "Mark this visit completed?" });
    expect(within(dialog).getByText(/You can still add notes afterwards/)).toBeInTheDocument();
  });

  it("a failed save keeps the text and says why; the same text is retried with the same id", async () => {
    const tried: AddNoteRequest[] = [];
    server.use(
      mockApi.post("/v1/visits/{visitId}/notes", ({ body }) => {
        tried.push(body);
        return tried.length < 3 ? problem("internal_error", 500) : note(1, body.body, body.id);
      }),
    );
    openAs(VISIT_PATH, DOCTOR);
    await userEvent.type(await box(), "Fever");
    const save = screen.getByRole("button", { name: "Save note" });
    await userEvent.click(save);
    expect(await screen.findByText("Could not save")).toBeInTheDocument();
    expect(await box()).toHaveValue("Fever");
    expect(screen.queryByText("Note saved")).toBeNull();
    await userEvent.click(save);
    await waitFor(() => expect(tried).toHaveLength(2));
    await waitFor(() => expect(save).toBeEnabled());
    // Another text is another note: the first one may have been stored after all.
    await userEvent.type(await box(), " and cough");
    await userEvent.click(save);
    expect(await screen.findByText("Note saved")).toBeInTheDocument();
    const [first, second, third] = tried;
    expect(second).toEqual(first);
    expect(third?.id).not.toBe(first?.id);
    expect(third?.body).toBe("Fever and cough");
  });

  it("what is typed survives a refetch, a failed refetch and another entry", async () => {
    const { supabase } = openAs(VISIT_PATH, DOCTOR);
    await userEvent.type(await box(), "Half a sent");
    await refetch(supabase);
    expect(await box()).toHaveValue("Half a sent");

    server.use(
      mockApi.get("/v1/visits/{visitId}", () => {
        reads += 1;
        return problem("rate_limited", 429);
      }),
    );
    await refetch(supabase);
    expect(await box()).toHaveValue("Half a sent");

    current = { ...VISIT, notes: [note(1, "Written on the phone")] };
    server.use(
      mockApi.get("/v1/visits/{visitId}", () => {
        reads += 1;
        return current;
      }),
    );
    await refetch(supabase);
    expect(await box("Amendment")).toHaveValue("Half a sent");
  });

  it("what is typed survives a failed check of who is signed in", async () => {
    const { queryClient } = openAs(VISIT_PATH, DOCTOR);
    await userEvent.type(await box(), "Half a sent");
    server.use(mockApi.get("/v1/me", () => problem("internal_error", 500)));
    await act(() => queryClient.refetchQueries());
    expect(await box()).toHaveValue("Half a sent");
  });

  it("when the visit stops taking notes, the text stays to be copied", async () => {
    const { supabase } = openAs(VISIT_PATH, DOCTOR);
    await userEvent.type(await box(), "Not saved yet");
    current = { ...VISIT, status: "cancelled", canAddNote: false };
    await refetch(supabase);
    expect(
      await screen.findByText("This visit no longer takes notes from you"),
    ).toBeInTheDocument();
    expect(await box()).toHaveValue("Not saved yet");
    expect(await box()).toHaveAttribute("readonly");
    expect(screen.queryByRole("button", { name: "Save note" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("No notes recorded")).toBeInTheDocument();
  });

  it("leaving with unsaved text asks first", async () => {
    const { router } = openAs(VISIT_PATH, DOCTOR);
    await userEvent.type(await box(), "Unsaved");
    const back = screen.getByRole("link", { name: "Back to the patient's visits" });
    await userEvent.click(back);
    const dialog = await screen.findByRole("dialog", { name: "Leave without saving?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Keep writing" }));
    expect(router.state.location.pathname).toBe(VISIT_PATH);
    expect(await box()).toHaveValue("Unsaved");

    await userEvent.click(back);
    await userEvent.click(await screen.findByRole("button", { name: "Leave" }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/patients/${VISIT.patient.id}`),
    );
  });

  it("an ended session is never held back by unsaved text", async () => {
    const { router, supabase } = openAs(VISIT_PATH, DOCTOR);
    await userEvent.type(await box(), "Unsaved");
    act(() => supabase.emit("SIGNED_OUT", null));
    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
  });
});

describe("everyone else", () => {
  it("another doctor reads, without a box or actions", async () => {
    current = { ...VISIT, canAddNote: false, notes: [note(1, "Viral fever")] };
    openAs(VISIT_PATH, DOCTOR);
    expect(await screen.findByText("Viral fever")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /Add amendment|Mark completed/ })).toBeNull();
  });

  it("reception reads, and completes the visit after a question", async () => {
    current = { ...VISIT, canAddNote: false, notes: [note(1, "Viral fever")] };
    server.use(
      mockApi.post("/v1/visits/{visitId}/complete", ({ body }) => {
        expect(body).toEqual({ expectedVersion: VISIT.version });
        current = { ...current, status: "completed", completedAt: "2026-12-25T05:00:00.000Z" };
        return current;
      }),
    );
    openAs(VISIT_PATH, RECEPTION);
    expect(await screen.findByText("View only for reception")).toBeInTheDocument();
    expect(screen.getByText("Viral fever")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Mark completed" }));
    const dialog = await screen.findByRole("dialog", { name: "Mark this visit completed?" });
    expect(within(dialog).getByText(/when the doctor says they're done/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Mark completed" }));
    expect(await screen.findByText("Visit of Sunita Deshmukh completed")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Mark completed" })).toBeNull(),
    );
  });

  it("a visit that has not started says when notes can be added", async () => {
    const { consultingAt: _, ...rest } = VISIT;
    current = { ...rest, status: "waiting", canAddNote: false };
    openAs(VISIT_PATH, DOCTOR);
    expect(await screen.findByText("No notes recorded")).toBeInTheDocument();
    expect(
      screen.getByText("Notes can be added once the consultation starts."),
    ).toBeInTheDocument();
  });

  it("a cancelled visit shows why", async () => {
    current = {
      ...VISIT,
      status: "cancelled",
      cancelledAt: "2026-12-25T05:00:00.000Z",
      cancelReason: "Had to leave",
      canAddNote: false,
    };
    openAs(VISIT_PATH, RECEPTION);
    expect(await screen.findByText("Had to leave")).toBeInTheDocument();
  });

  it("a visit that cannot be loaded can be retried", async () => {
    server.use(mockApi.get("/v1/visits/{visitId}", () => problem("not_found", 404)));
    openAs(VISIT_PATH, DOCTOR);
    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
