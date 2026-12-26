import type { CreatePatientRequest, FindDuplicatesRequest, PatientMatch } from "@oneswasth/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { me, openAs, startInEnglish } from "../../app";
import { mockApi, problem } from "../../msw/http";
import { server } from "../../msw/server";
import { CORRECTION, DETAIL, DOCTOR, LIKELY, MATCH, RAMESH, RECEPTION } from "./helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

let probes: FindDuplicatesRequest[];
let created: CreatePatientRequest[];
let matches: PatientMatch[];

startInEnglish();
beforeEach(() => {
  probes = [];
  created = [];
  matches = [];
  server.use(
    mockApi.get("/v1/me", () => me(RECEPTION)),
    mockApi.get("/v1/patients/count", () => ({ count: 1 })),
    mockApi.get("/v1/patient-corrections", () => ({ items: [] })),
    mockApi.get("/v1/patients/{patientId}", () => DETAIL),
    mockApi.get("/v1/patients/{patientId}/visits", () => ({ items: [], clinicDate: "2026-12-25" })),
    mockApi.post("/v1/patients/find-duplicates", ({ body }) => {
      probes.push(body as FindDuplicatesRequest);
      return { items: matches };
    }),
    // Like the API: refuses while a match was not acknowledged.
    mockApi.post("/v1/patients", ({ body }) => {
      const asked = body as CreatePatientRequest;
      created.push(asked);
      const shown = asked.acknowledgedDuplicateIds ?? [];
      return matches.every((m) => shown.includes(m.id))
        ? { ...DETAIL, id: asked.id, patientNumber: 1058, fullName: asked.fullName }
        : problem("possible_duplicate", 409);
    }),
  );
});

const field = (label: RegExp) => screen.findByLabelText(label);
const submit = (name: string) => userEvent.click(screen.getByRole("button", { name }));

describe("/patients/new", () => {
  it("needs only a name, hints at age, and offers the next registration with a new id", async () => {
    openAs("/patients/new", RECEPTION);
    await field(/^Full name/);
    await submit("Register patient");
    expect(await screen.findByText(/Enter the patient's full name/)).toBeInTheDocument();
    expect(created).toEqual([]);

    await userEvent.type(await field(/^Full name/), "Tanvi Kale");
    expect(screen.getByText(/No age or date of birth yet/)).toBeInTheDocument();
    expect(
      await screen.findByText("No existing patients match this name or mobile."),
    ).toBeVisible();
    await submit("Register patient");
    expect(await screen.findByText("Tanvi Kale is registered as PAT-1058")).toBeInTheDocument();
    // The form stays, to be read only, and the new patient is not reported as their own duplicate.
    expect(await field(/^Full name/)).toHaveValue("Tanvi Kale");
    expect(await field(/^Full name/)).toBeDisabled();
    expect(screen.queryByText(/No existing patients match/)).toBeNull();
    expect(screen.getByRole("link", { name: /Open profile/ })).toBeInTheDocument();

    await submit("Register another");
    expect(await field(/^Full name/)).toHaveValue("");
    await userEvent.type(await field(/^Full name/), "Omkar Sawant");
    await submit("Register patient");
    await screen.findByText("Omkar Sawant is registered as PAT-1058");
    expect(created[1]?.id).not.toBe(created[0]?.id);
  });

  it("says it is not saved yet, and Cancel goes back to the list", async () => {
    server.use(mockApi.post("/v1/patients/search", () => ({ items: [] })));
    const { router } = openAs("/patients/new", RECEPTION);
    expect(await screen.findByText("Not saved yet")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Cancel" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/patients"));
  });

  it("sends what was filled in, in the API's form", async () => {
    openAs("/patients/new", RECEPTION);
    await userEvent.type(await field(/^Full name/), "Sunita Patil");
    await userEvent.type(await field(/^Mobile number/), "98230 44120");
    await userEvent.type(await field(/^Age/), "49");
    await userEvent.click(screen.getByRole("button", { name: "Female" }));
    expect(screen.queryByText(/No age or date of birth yet/)).toBeNull();
    await submit("Register patient");
    await screen.findByText(/is registered as/);
    expect(created[0]).toEqual({
      id: expect.any(String),
      fullName: "Sunita Patil",
      mobileE164: "+919823044120",
      ageYears: 49,
      gender: "female",
      acknowledgedDuplicateIds: [],
    });
  });

  it("a date of birth takes the place of an age; wrong values are named", async () => {
    openAs("/patients/new", RECEPTION);
    await userEvent.type(await field(/^Full name/), "Sunita Patil");
    await userEvent.type(await field(/^Mobile number/), "12345");
    await userEvent.type(await field(/^Age/), "200");
    await submit("Register patient");
    expect(await screen.findByText("Enter a 10-digit Indian mobile number.")).toBeInTheDocument();
    expect(screen.getByText("Enter an age from 0 to 120.")).toBeInTheDocument();
    fireEvent.change(await field(/^Date of birth/), { target: { value: "1972-03-12" } });
    expect(await field(/^Age/)).toHaveValue("");
    expect(await field(/^Age/)).toBeDisabled();
  });

  it("shows matches as they are found; one click registers a new patient anyway", async () => {
    matches = [MATCH];
    openAs("/patients/new", RECEPTION);
    await userEvent.type(await field(/^Full name/), "Ra");
    await userEvent.type(await field(/^Full name/), "mesh");
    const panel = await screen.findByRole("region", { name: "1 possible existing patient" });
    expect(within(panel).getByText("Similar name")).toBeInTheDocument();
    expect(within(panel).getByText("PAT-1042")).toBeInTheDocument();
    expect(within(panel).getByText("Ramesh").tagName).toBe("MARK");
    // Opened in a new tab, so the form is not lost.
    expect(within(panel).getByRole("link")).toHaveAttribute("target", "_blank");
    expect(probes).toEqual([{ fullName: "Ramesh" }]); // debounced, and not for two letters

    await submit("Register as new patient");
    await screen.findByText("Ramesh is registered as PAT-1058");
    expect(created).toHaveLength(1);
    expect(created[0]?.acknowledgedDuplicateIds).toEqual([RAMESH.id]);
  });

  it("a likely same person: registers only after someone says it is a different one", async () => {
    matches = [LIKELY];
    openAs("/patients/new", RECEPTION);
    await userEvent.type(await field(/^Full name/), "Ramesh Patil");
    await userEvent.type(await field(/^Mobile number/), "98230 44120");
    const panel = await screen.findByRole("region", { name: /looks like an existing patient/ });
    expect(within(panel).getByText("Same mobile")).toBeInTheDocument();
    await submit("Register as new patient");
    expect(await within(panel).findByText(/Check the profile first/)).toBeInTheDocument();
    expect(panel).toHaveFocus();
    expect(created).toEqual([]);

    await submit("No, this is a different person");
    expect(await screen.findByRole("region", { name: "1 possible existing patient" })).toBe(panel);
    await submit("Register as new patient");
    await screen.findByText("Ramesh Patil is registered as PAT-1058");
    expect(created[0]?.acknowledgedDuplicateIds).toEqual([RAMESH.id]);
  });

  it("a hint seen before the mobile was typed does not count for the likely match after it", async () => {
    matches = [MATCH];
    openAs("/patients/new", RECEPTION);
    await userEvent.type(await field(/^Full name/), "Ramesh Patil");
    await screen.findByRole("region", { name: "1 possible existing patient" });
    matches = [LIKELY];
    // Enter straight after the mobile, before the check has caught up.
    fireEvent.change(await field(/^Mobile number/), { target: { value: "98230 44120" } });
    await submit("Register as new patient");
    await screen.findByRole("region", { name: /looks like an existing patient/ });
    expect(created.map((c) => c.acknowledgedDuplicateIds)).toEqual([[]]);
  });

  it("a match only the API saw (409): it is shown, focused, and the next click goes through", async () => {
    openAs("/patients/new", RECEPTION);
    // Too short to be checked while typing, so the first answer comes from the save.
    await userEvent.type(await field(/^Full name/), "Om");
    matches = [{ ...MATCH, fullName: "Om" }];
    await submit("Register patient");
    const panel = await screen.findByRole("region", { name: "1 possible existing patient" });
    expect(screen.getByText(/This may be an existing patient/)).toBeInTheDocument();
    await waitFor(() => expect(panel).toHaveFocus());
    await submit("Register as new patient");
    await screen.findByText("Om is registered as PAT-1058");
    expect(created[1]?.id).toBe(created[0]?.id);
  });

  it("a failed check does not stop the registration", async () => {
    server.use(mockApi.post("/v1/patients/find-duplicates", () => problem("rate_limited", 429)));
    openAs("/patients/new", RECEPTION);
    await userEvent.type(await field(/^Full name/), "Tanvi Kale");
    expect(await screen.findByText(/Could not check for existing patients/)).toBeInTheDocument();
    await submit("Register patient");
    expect(await screen.findByText(/is registered as/)).toBeInTheDocument();
  });
});

describe("/patients/:patientId/edit", () => {
  const EDIT = `/patients/${RAMESH.id}/edit`;

  it("sends only what changed, with the version", async () => {
    const sent: unknown[] = [];
    server.use(
      mockApi.patch("/v1/patients/{patientId}", ({ body }) => {
        sent.push(body);
        return { ...DETAIL, version: 4 };
      }),
    );
    openAs(EDIT, RECEPTION);
    expect(await field(/^Age/)).toHaveValue("54");
    expect(await field(/^Mobile number/)).toHaveValue("98230 44120");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await userEvent.clear(await field(/^Mobile number/));
    fireEvent.change(await field(/^Date of birth/), { target: { value: "1972-03-12" } });
    await submit("Save");
    await waitFor(() =>
      expect(sent).toEqual([
        { expectedVersion: 3, mobileE164: null, ageYears: null, dob: "1972-03-12" },
      ]),
    );
  });

  it("someone else saved first: offers a reload, which shows their version", async () => {
    server.use(mockApi.patch("/v1/patients/{patientId}", () => problem("stale_version", 409)));
    openAs(EDIT, RECEPTION);
    await userEvent.type(await field(/^Full name/), " Rao");
    await submit("Save");
    expect(await screen.findByText("Someone else updated this")).toBeInTheDocument();
    server.use(
      mockApi.get("/v1/patients/{patientId}", () => ({
        ...DETAIL,
        fullName: "Ramesh V Patil",
        version: 4,
      })),
    );
    await submit("Reload");
    await waitFor(async () => expect(await field(/^Full name/)).toHaveValue("Ramesh V Patil"));
    expect(screen.queryByText("Someone else updated this")).toBeNull();
  });

  it("a date of birth the API refuses is named on the field", async () => {
    server.use(mockApi.patch("/v1/patients/{patientId}", () => problem("validation_failed", 400)));
    openAs(EDIT, RECEPTION);
    fireEvent.change(await field(/^Date of birth/), { target: { value: "2099-01-01" } });
    await submit("Save");
    expect(await screen.findByText(/not in the future/)).toBeInTheDocument();
  });
});

describe("/patients/:patientId", () => {
  const PROFILE = `/patients/${RAMESH.id}`;

  it("receptionist: the details, the tabs, and a correction to act on", async () => {
    let openCorrections = [CORRECTION];
    server.use(
      mockApi.get("/v1/patients/{patientId}", () => ({ ...DETAIL, openCorrections })),
      mockApi.post("/v1/patient-corrections/{correctionId}/apply", () => {
        openCorrections = [];
        return { ...CORRECTION, status: "applied" as const };
      }),
    );
    openAs(PROFILE, RECEPTION);
    expect(await screen.findByRole("heading", { level: 1, name: "Ramesh Patil" })).toBeVisible();
    expect(screen.getByText("PAT-1042 · 54 yrs · Male · +91 98230 44120")).toBeInTheDocument();
    expect(screen.getByText("20 Dec 2026 by Priya Nair")).toBeInTheDocument();
    expect(screen.getByText("Kothrud, Pune")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Suggest correction" })).toBeNull();
    expect(screen.getAllByRole("link", { name: "Edit registration" })).toHaveLength(2);

    await userEvent.click(screen.getByRole("button", { name: "Mark as done" }));
    await waitFor(() => expect(screen.queryByText("Age should be 45")).toBeNull());

    await userEvent.click(screen.getByRole("link", { name: "Visit history" }));
    expect(await screen.findByText("No visits yet")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Documents" }));
    expect(await screen.findByText("No documents yet")).toBeInTheDocument();
  });

  it("doctor: view only, and can suggest a correction", async () => {
    const sent: { id: string; note: string }[] = [];
    server.use(
      mockApi.get("/v1/me", () => me(DOCTOR)),
      mockApi.get("/v1/patients/{patientId}", () => ({
        ...DETAIL,
        openCorrections: sent.length > 0 ? [CORRECTION] : [],
      })),
      mockApi.post("/v1/patients/{patientId}/corrections", ({ body }) => {
        sent.push(body as { id: string; note: string });
        return CORRECTION;
      }),
    );
    openAs(PROFILE, DOCTOR);
    expect(await screen.findByText("View only for doctors")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Edit registration" })).toBeNull();
    await submit("Suggest correction");
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Send to reception" }));
    expect(await within(dialog).findByText(/Say what is wrong/)).toBeInTheDocument();
    await userEvent.type(within(dialog).getByRole("textbox"), "Age should be 45");
    await userEvent.click(within(dialog).getByRole("button", { name: "Send to reception" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent[0]?.note).toBe("Age should be 45");
    expect(await screen.findByText(/Reception will check this/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark as done" })).toBeNull();
  });

  it("a patient that does not exist says so", async () => {
    server.use(mockApi.get("/v1/patients/{patientId}", () => problem("not_found", 404)));
    openAs(PROFILE, RECEPTION);
    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
