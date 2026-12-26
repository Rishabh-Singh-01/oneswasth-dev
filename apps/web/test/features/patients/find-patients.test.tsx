import type { SearchPatientsRequest } from "@oneswasth/shared";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { me, openAs, startInEnglish } from "../../app";
import { mockApi, problem } from "../../msw/http";
import { server } from "../../msw/server";
import { CORRECTION, DETAIL, DOCTOR, patient, RAMESH, RECEPTION } from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

const LAST_VISIT = {
  visitId: "00000000-0000-7000-8000-000000000401",
  clinicDate: "2026-11-12",
  doctorName: "Dr Asha Rao",
};
let searches: SearchPatientsRequest[];

startInEnglish();
beforeEach(() => {
  searches = [];
  server.use(
    mockApi.get("/v1/me", () => me(RECEPTION)),
    mockApi.get("/v1/patients/count", () => ({ count: 148 })),
    mockApi.get("/v1/patient-corrections", () => ({ items: [] })),
    mockApi.post("/v1/patients/search", ({ body }) => {
      const asked = body as SearchPatientsRequest;
      searches.push(asked);
      if (asked.query) {
        return { items: asked.query.startsWith("ram") ? [RAMESH] : [] };
      }
      return asked.cursor
        ? { items: [patient(1)] }
        : { items: [patient(3), patient(2)], nextCursor: "next" };
    }),
  );
});

const box = () => screen.findByRole("searchbox", { name: "Search patients" });

describe("/patients (receptionist)", () => {
  it("lists patients with the total, and loads more", async () => {
    openAs("/patients", RECEPTION);
    expect(await screen.findByText("148 registered")).toBeInTheDocument();
    expect(await screen.findAllByText("Showing 2 of 148")).toHaveLength(2); // above and below
    expect(await screen.findByRole("link", { name: "Patient 3" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByRole("link", { name: "Patient 1" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Patient 3" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
    expect(searches.at(-1)?.cursor).toBe("next");
  });

  it("shows only who is due for a follow-up, and says so in the row", async () => {
    const due = { id: patient(9).id, dueDate: "2026-12-23", dueState: "overdue" as const };
    server.use(
      mockApi.post("/v1/patients/search", ({ body }) => {
        const asked = body as SearchPatientsRequest;
        searches.push(asked);
        return { items: asked.followUpDue ? [{ ...RAMESH, followUp: due }] : [patient(3)] };
      }),
    );
    const { router } = openAs("/patients", RECEPTION);
    await screen.findByRole("link", { name: "Patient 3" });
    await userEvent.click(screen.getByRole("button", { name: "Follow-up due" }));
    const row = (await screen.findByRole("link", { name: "Ramesh Patil" })).closest("tr");
    expect(within(row as HTMLElement).getByText("Overdue")).toBeInTheDocument();
    expect(within(row as HTMLElement).getByText("23 Dec 2026")).toBeInTheDocument();
    expect(screen.queryByText(/of 148/)).toBeNull(); // the total counts everybody
    expect(router.state.location.search).toBe("?followUp=due");
    await userEvent.click(screen.getByRole("button", { name: "All" }));
    expect(await screen.findByRole("link", { name: "Patient 3" })).toBeInTheDocument();
  });

  it("searches once typing stops, and keeps the text out of the URL", async () => {
    const { router } = openAs("/patients", RECEPTION);
    await screen.findByRole("link", { name: "Patient 3" });
    await userEvent.type(await box(), "ramesh");
    const row = (await screen.findByRole("link", { name: "Ramesh Patil" })).closest("tr");
    expect(within(row as HTMLElement).getByText("PAT-1042")).toBeInTheDocument();
    expect(within(row as HTMLElement).getByText("54 yrs · Male")).toBeInTheDocument();
    expect(within(row as HTMLElement).getByText("+91 98230 44120")).toBeInTheDocument();
    expect(within(row as HTMLElement).getByText("Not seen yet")).toBeInTheDocument();
    expect(searches.filter((s) => s.query).map((s) => s.query)).toEqual(["ramesh"]);
    expect(router.state.location.search).toBe("");

    await userEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(await screen.findByRole("link", { name: "Patient 3" })).toBeInTheDocument();
  });

  it("a search with no match offers to register", async () => {
    openAs("/patients", RECEPTION);
    await userEvent.type(await box(), "zzz");
    expect(await screen.findByText('No patients match "zzz"')).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Register patient/ })).toHaveLength(2);
  });

  it("no exact match: suggests similar names, and still offers to register", async () => {
    server.use(
      mockApi.post("/v1/patients/search", ({ body }) =>
        (body as SearchPatientsRequest).query
          ? { items: [], suggestions: [RAMESH] }
          : { items: [patient(3)] },
      ),
    );
    openAs("/patients", RECEPTION);
    await userEvent.type(await box(), "ramish");
    expect(await screen.findByText("Did you mean…")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ramesh Patil" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Register patient/ })).toHaveLength(2);
  });

  it("registering starts with what was typed, once, and never through the URL or history", async () => {
    server.use(mockApi.post("/v1/patients/find-duplicates", () => ({ items: [] })));
    const { router } = openAs("/patients", RECEPTION);
    await userEvent.type(await box(), "tanvi kale 9823044120");
    await userEvent.click(screen.getAllByRole("link", { name: /Register patient/ })[0] as Element);
    expect(await screen.findByLabelText(/^Full name/)).toHaveValue("Tanvi Kale");
    expect(screen.getByLabelText(/^Mobile number/)).toHaveValue("98230 44120");
    expect(router.state.location).toMatchObject({ search: "", hash: "", state: null });

    await router.navigate("/patients");
    await box();
    await router.navigate("/patients/new");
    expect(await screen.findByLabelText(/^Full name/)).toHaveValue("");
  });

  it("/ focuses the search from the page, and stays a character inside it", async () => {
    openAs("/patients", RECEPTION);
    const input = await box();
    await userEvent.keyboard("/");
    expect(input).toHaveFocus();
    expect(input).toHaveValue("");
    await userEvent.keyboard("/");
    expect(input).toHaveValue("/");
  });

  it("a failed search says so and can be retried", async () => {
    server.use(mockApi.post("/v1/patients/search", () => problem("rate_limited", 429)));
    openAs("/patients", RECEPTION);
    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});

describe("the Corrections tab", () => {
  it("shows the count, and marking one as done removes it", async () => {
    let open = [{ ...CORRECTION, patientName: "Ramesh Patil", patientNumber: 1042 }];
    server.use(
      mockApi.get("/v1/patient-corrections", () => ({ items: open })),
      mockApi.post("/v1/patient-corrections/{correctionId}/apply", () => {
        open = [];
        return { ...CORRECTION, status: "applied" as const };
      }),
    );
    openAs("/patients", RECEPTION);
    await userEvent.click(await screen.findByRole("link", { name: /Corrections\s*1/ }));
    expect(await screen.findByText("Age should be 45")).toBeInTheDocument();
    expect(screen.getByText("Dr Asha Rao")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Mark as done" }));
    expect(await screen.findByText("Nothing to correct")).toBeInTheDocument();
  });

  it("one a colleague already resolved: says so", async () => {
    server.use(
      mockApi.get("/v1/patient-corrections", () => ({
        items: [{ ...CORRECTION, patientName: "Ramesh Patil", patientNumber: 1042 }],
      })),
      mockApi.post("/v1/patient-corrections/{correctionId}/dismiss", () =>
        problem("invalid_transition", 409),
      ),
    );
    openAs("/patients?tab=corrections", RECEPTION);
    await userEvent.click(await screen.findByRole("button", { name: "Dismiss" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});

describe("/patient-search (doctor)", () => {
  beforeEach(() => {
    server.use(
      mockApi.get("/v1/me", () => me(DOCTOR)),
      // First: the profile's path would match it too.
      mockApi.get("/v1/patients/recently-seen", () => ({
        items: [patient(7, { lastVisit: LAST_VISIT })],
      })),
      mockApi.get("/v1/patients/{patientId}", () => DETAIL),
      mockApi.get("/v1/patients/{patientId}/visits", () => ({
        items: [],
        clinicDate: "2026-12-25",
      })),
    );
  });

  it("starts with the recently seen, never offers to register, and opens a profile", async () => {
    openAs("/patient-search", DOCTOR);
    expect(await screen.findByText("Recently seen")).toBeInTheDocument();
    const seen = (await screen.findByRole("link", { name: "Patient 7" })).closest("tr");
    expect(seen).toHaveTextContent(/12 Nov 2026.*Dr Asha Rao/);
    expect(searches).toEqual([]);
    expect(screen.queryByRole("columnheader", { name: "Follow-up" })).toBeNull();
    await userEvent.type(await box(), "zzz");
    expect(await screen.findByText(/Reception registers new patients/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Register patient/ })).toBeNull();

    await userEvent.clear(await box());
    await userEvent.type(await box(), "ram");
    await userEvent.click(await screen.findByRole("link", { name: "Ramesh Patil" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Ramesh Patil" })).toBeVisible();
    // The profile is part of Patient search in the doctor's rail.
    expect(screen.getByRole("link", { name: /Patient search/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});

describe("a doctor who has seen nobody", () => {
  it("gets an explanation and can still search", async () => {
    server.use(mockApi.get("/v1/patients/recently-seen", () => ({ items: [] })));
    openAs("/patient-search", DOCTOR);
    expect(await screen.findByText("Nobody seen yet")).toBeInTheDocument();
    await userEvent.type(await box(), "ram");
    expect(await screen.findByRole("link", { name: "Ramesh Patil" })).toBeInTheDocument();
  });
});

describe("pages of another role", () => {
  it.each([
    ["doctor", DOCTOR, "/patients"],
    ["doctor", DOCTOR, "/patients/new"],
    ["doctor", DOCTOR, `/patients/${RAMESH.id}/edit`],
    ["receptionist", RECEPTION, "/patient-search"],
  ])("%s: %s", async (_who, profile, path) => {
    server.use(mockApi.get("/v1/me", () => me(profile)));
    const { router } = openAs(path, profile);
    await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard"));
  });

  it("an owner without another role is sent to setup, also from a profile", async () => {
    const owner = { roles: ["owner" as const], access: "active" as const };
    server.use(mockApi.get("/v1/me", () => me(owner)));
    const { router } = openAs(`/patients/${RAMESH.id}`, owner);
    await waitFor(() => expect(router.state.location.pathname).toBe("/setup"));
  });
});
