import type { PatientVisitListResponse } from "@oneswasth/shared";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openAs, startInEnglish } from "../../app";
import { QUEUE_BOARD } from "../../msw/empty-queue";
import { mockApi, problem } from "../../msw/http";
import { server } from "../../msw/server";
import { DETAIL, DOCTOR, RECEPTION } from "../patients/helpers";
import { myQueue, SUNITA } from "../queue/helpers";
import { historyRow } from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

const TODAY = "2026-12-25";
const PROFILE = `/patients/${DETAIL.id}`;
const NOW = {
  status: "consulting" as const,
  clinicDate: TODAY,
  registeredAt: "2026-12-25T04:38:00.000Z",
  doctorName: "Dr. Rajesh Kulkarni",
};

let pages: Record<string, PatientVisitListResponse>;
let asked: URLSearchParams[];

startInEnglish();
beforeEach(() => {
  asked = [];
  pages = { "": { items: [], clinicDate: TODAY } };
  server.use(
    mockApi.get("/v1/patients/{patientId}", () => DETAIL),
    mockApi.get("/v1/queues/today", () => QUEUE_BOARD),
    mockApi.get("/v1/patients/{patientId}/visits", ({ request }) => {
      const query = new URL(request.url).searchParams;
      asked.push(query);
      return pages[query.get("cursor") ?? ""] ?? problem("not_found", 404);
    }),
  );
});

const rowOf = async (number: string) =>
  within((await screen.findByText(number)).closest("tr") as HTMLElement);

describe("the Visit history tab", () => {
  it("shows doctors what was written, and loads more", async () => {
    pages = {
      "": {
        clinicDate: TODAY,
        nextCursor: "next",
        items: [
          historyRow(3, { noteCount: 3, notePreview: "BP 134/86", reason: "Routine check" }),
          historyRow(2, { reason: "Ankle sprain" }),
        ],
      },
      next: {
        clinicDate: TODAY,
        items: [historyRow(1, { noteCount: 1, notePreview: "Headache" })],
      },
    };
    openAs(`${PROFILE}?tab=visits`, DOCTOR);
    const first = await rowOf("VIS-1003");
    expect(first.getByText("BP 134/86")).toBeInTheDocument();
    expect(first.getByText("+2 amendments")).toBeInTheDocument();
    expect(first.getByText("12 Nov 2026 · 11:20 am")).toBeInTheDocument();
    expect(first.getByRole("link", { name: "Open visit VIS-1003" })).toHaveAttribute(
      "href",
      `/visits/${historyRow(3).id}`,
    );
    expect((await rowOf("VIS-1002")).getByText("Ankle sprain · No notes recorded")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect((await rowOf("VIS-1001")).getByText("Headache")).toBeInTheDocument();
  });

  it("tells reception only that there are notes", async () => {
    pages[""] = { clinicDate: TODAY, items: [historyRow(2, { noteCount: 2 }), historyRow(1)] };
    openAs(`${PROFILE}?tab=visits`, RECEPTION);
    expect((await rowOf("VIS-1002")).getByText("Has notes")).toBeInTheDocument();
    // Neither notes nor records.
    expect((await rowOf("VIS-1001")).getAllByText("—")).toHaveLength(2);
    expect(screen.queryByText(/amendment|No notes recorded/)).toBeNull();
  });

  it("says what each visit left behind", async () => {
    const followUp = { id: historyRow(9).id, dueDate: "2026-12-30", dueState: "upcoming" as const };
    const documents = { prescriptions: 1, medicalReports: 2, others: 0 };
    pages[""] = { clinicDate: TODAY, items: [historyRow(2, { documents, followUp })] };
    openAs(`${PROFILE}?tab=visits`, RECEPTION);
    expect((await rowOf("VIS-1002")).getByText("1 Rx · 2 reports · follow-up")).toBeVisible();
  });

  it("a patient who never came", async () => {
    openAs(`${PROFILE}?tab=visits`, RECEPTION);
    expect(await screen.findByText("No visits yet")).toBeInTheDocument();
  });
});

describe("today's visit on the profile", () => {
  it("shows the visit with a way to open it", async () => {
    pages[""] = {
      clinicDate: TODAY,
      items: [historyRow(9, { ...NOW, reason: "Fever" }), historyRow(1)],
    };
    openAs(PROFILE, DOCTOR);
    const card = within(await screen.findByRole("region", { name: "Today's visit" }));
    expect(card.getByText("Dr. Rajesh Kulkarni")).toBeInTheDocument();
    expect(card.getByText("Walk-in · checked in 10:08 am")).toBeInTheDocument();
    expect(card.getByText("Fever")).toBeInTheDocument();
    const href = `/visits/${historyRow(9).id}`;
    expect(card.getByRole("link", { name: /Open visit detail/ })).toHaveAttribute("href", href);
    expect(screen.getByRole("link", { name: "Open today's visit" })).toHaveAttribute("href", href);
    expect(screen.getAllByText("Consulting")).toHaveLength(2); // beside the name and on the card
  });

  it("a completed visit can be opened, but the patient is not marked as here", async () => {
    pages[""] = {
      clinicDate: TODAY,
      items: [historyRow(9, { ...NOW, status: "completed" })],
    };
    openAs(PROFILE, RECEPTION);
    expect(await screen.findByRole("link", { name: "Open today's visit" })).toBeInTheDocument();
    expect(screen.getAllByText("Completed")).toHaveLength(1); // the card only
    expect(screen.getByRole("button", { name: /^Add to queue/ })).toBeInTheDocument();
  });

  it("not for a cancelled visit or one of another day", async () => {
    pages[""] = {
      clinicDate: TODAY,
      items: [historyRow(9, { ...NOW, status: "cancelled" }), historyRow(1)],
    };
    openAs(`${PROFILE}?tab=visits`, RECEPTION);
    await rowOf("VIS-1009");
    expect(screen.queryByRole("link", { name: "Open today's visit" })).toBeNull();
    await userEvent.click(screen.getByRole("link", { name: "Overview" }));
    expect(await screen.findByText("Registration details")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Today's visit" })).toBeNull();
  });
});

describe("the previous visit in My queue", () => {
  beforeEach(() => {
    server.use(mockApi.get("/v1/queues/mine", () => myQueue({ consulting: SUNITA })));
  });

  it("is beside the current patient", async () => {
    pages[""] = {
      clinicDate: TODAY,
      items: [historyRow(1, { noteCount: 1, notePreview: "Routine check" })],
    };
    openAs("/my-queue", DOCTOR);
    const now = within(await screen.findByRole("region", { name: "Sunita Deshmukh" }));
    expect(await now.findByText("Routine check")).toBeInTheDocument();
    expect(now.getByRole("link", { name: "12 Nov 2026" })).toBeInTheDocument();
    expect(now.getByRole("link", { name: /Open visit detail/ })).toHaveAttribute(
      "href",
      `/visits/${SUNITA.id}`,
    );
    expect(Object.fromEntries(asked[0] ?? [])).toEqual({ status: "completed", limit: "1" });
    expect(now.getByText(/Dr\. Meera Deshmukh/)).toBeInTheDocument();
  });

  it('says "you" for the doctor\'s own visit', async () => {
    const own = SUNITA.doctorId ? { doctorId: SUNITA.doctorId } : {};
    pages[""] = { clinicDate: TODAY, items: [historyRow(1, own)] };
    openAs("/my-queue", DOCTOR);
    const now = within(await screen.findByRole("region", { name: "Sunita Deshmukh" }));
    expect(await now.findByText(/^Last visit · .*you$/)).toBeInTheDocument();
    expect(now.queryByText(/Meera Deshmukh/)).toBeNull();
  });

  it("a first visit says so", async () => {
    openAs("/my-queue", DOCTOR);
    expect(await screen.findByText("No earlier visits at this clinic.")).toBeInTheDocument();
  });

  it("failing to load does not touch the queue", async () => {
    pages = {};
    openAs("/my-queue", DOCTOR);
    expect(await screen.findByRole("button", { name: "Mark completed" })).toBeEnabled();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
