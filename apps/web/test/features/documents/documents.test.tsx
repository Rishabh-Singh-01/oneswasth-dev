import type {
  CreateDocumentRequest,
  CreateUploadUrlRequest,
  Document,
  DocumentDetail,
} from "@oneswasth/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startDownload } from "../../../src/lib/download";
import { toJpeg } from "../../../src/lib/image";
import { openAs, startInEnglish } from "../../app";
import { mockApi, problem } from "../../msw/http";
import { server } from "../../msw/server";
import { REVIEW, TODAY } from "../follow-ups/helpers";
import { DETAIL, RAMESH } from "../patients/helpers";
import { board, DOCTOR, myQueue, RECEPTION, SUNITA } from "../queue/helpers";
import { historyRow, VISIT, VISIT_PATH } from "../visits/helpers";

vi.mock("../../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));
// jsdom draws nothing; the browser suite uploads a real photo.
vi.mock("../../../src/lib/image", () => ({ toJpeg: vi.fn() }));
vi.mock("../../../src/lib/download", () => ({ startDownload: vi.fn() }));

const STORAGE = "https://files.example.test";
const TAB = `/patients/${RAMESH.id}?tab=documents`;
const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`;

const document = (n: number, over: Partial<Document> = {}): Document => ({
  id: id(2000 + n),
  patientId: RAMESH.id,
  type: "medical_report",
  title: "Lipid panel",
  documentDate: "2026-11-10",
  visit: { id: historyRow(8).id, visitNumber: 1988, clinicDate: "2026-11-12" },
  file: {
    id: id(2100 + n),
    versionNumber: 1,
    mimeType: "image/jpeg",
    sizeBytes: 1000,
    uploadedAt: "2026-11-12T06:00:00.000Z",
    uploadedBy: "Priya Nair",
  },
  uploadedAt: "2026-11-12T06:00:00.000Z",
  version: 3,
  ...over,
});
const LIPID = document(1);
const RX = document(2, { type: "prescription", title: undefined, documentDate: undefined });
const ECG = document(3, { type: "other", title: "ECG summary", visit: undefined });
const WRONG = document(4, {
  title: "Someone else",
  error: { at: "2026-12-24T06:00:00.000Z", by: "Priya Nair", reason: "Another patient" },
});

let documents: Document[];
let wrong: Document[];
let links: CreateUploadUrlRequest[];
let created: CreateDocumentRequest[];
let puts: string[];
/** What Storage answers, by upload; 200 when empty. */
let storage: ((n: number) => Response | Promise<Response>) | undefined;

startInEnglish();
afterEach(() => vi.restoreAllMocks());
beforeEach(() => {
  documents = [];
  wrong = [];
  links = [];
  created = [];
  puts = [];
  storage = undefined;
  vi.mocked(startDownload).mockClear();
  vi.mocked(toJpeg)
    .mockReset()
    .mockImplementation(async () => new Blob(["small"], { type: "image/jpeg" }));
  // Vitest cannot send a jsdom Blob, so its size goes in its place.
  const send = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation((to, init) =>
    send(to, init?.body instanceof Blob ? { ...init, body: String(init.body.size) } : init),
  );
  URL.createObjectURL = vi.fn(() => "blob:shown");
  URL.revokeObjectURL = vi.fn();
  server.use(
    mockApi.get("/v1/queues/today", () => board()),
    mockApi.get("/v1/patients/{patientId}", () => DETAIL),
    mockApi.get("/v1/patients/{patientId}/visits", {
      items: [historyRow(8), historyRow(7, { status: "cancelled" })],
      clinicDate: TODAY,
    }),
    mockApi.get("/v1/patients/{patientId}/documents", ({ request }) => {
      const onlyErrors = new URL(request.url).searchParams.get("errors") === "only";
      const items = onlyErrors ? wrong : documents;
      return { items, count: documents.length, errorCount: wrong.length };
    }),
    mockApi.post("/v1/documents/upload-url", ({ body }) => {
      const asked = body as CreateUploadUrlRequest;
      links.push(asked);
      return {
        signedUrl: `${STORAGE}/${asked.fileId}`,
        headers: { "content-type": asked.mimeType, "cache-control": "no-store" },
      };
    }),
    http.put(`${STORAGE}/:fileId`, ({ params, request }) => {
      puts.push(`${String(params.fileId)} ${request.headers.get("content-type")}`);
      return storage?.(puts.length) ?? new HttpResponse(null, { status: 200 });
    }),
    mockApi.post("/v1/documents", ({ body }) => {
      const asked = body as CreateDocumentRequest;
      created.push(asked);
      const saved = document(created.length, { id: asked.id });
      documents = [saved, ...documents];
      return saved;
    }),
  );
});

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const photo = (name: string) => new File([PNG], name, { type: "image/png" });
const pdf = (name: string) => new File(["%PDF-1.7 report"], name, { type: "application/pdf" });

const button = (name: string | RegExp) => screen.findByRole("button", { name });
const click = async (name: string | RegExp) => userEvent.click(await button(name));
const inDialog = async () => within(await screen.findByRole("dialog"));
type InDialog = Awaited<ReturnType<typeof inDialog>>;
const choose = (dialog: InDialog, ...files: File[]) =>
  userEvent.upload(dialog.getByLabelText(/choose/i), files);

async function openUpload() {
  // The page's own; the tab has a second one.
  const top = async () => (await screen.findAllByRole("button", { name: "Upload document" }))[0];
  await waitFor(async () => expect(await top()).toBeEnabled());
  await userEvent.click((await top()) as HTMLElement);
  return inDialog();
}
async function pick(title: string, action: string) {
  await click(`More actions: ${title}`);
  await userEvent.click(await screen.findByRole("menuitem", { name: action }));
  return inDialog();
}

describe("uploading", () => {
  it("asks for a file and a type, and never suggests a visit from the profile", async () => {
    openAs(TAB, RECEPTION);
    expect(await screen.findByText("No documents yet")).toBeInTheDocument();
    const dialog = await openUpload();
    expect(dialog.getByLabelText(/^Visit/)).toHaveDisplayValue("Not linked to a visit");
    expect(dialog.getByText(/^For Ramesh Patil \(PAT-1042\)/)).toBeInTheDocument();
    expect(dialog.getByText(/never linked to today's visit automatically/)).toBeInTheDocument();
    // Two visits of one day are told apart by the doctor.
    expect(
      within(dialog.getByLabelText(/^Visit/)).getByRole("option", {
        name: "VIS-1008 · 12 Nov 2026 · Dr. Meera Deshmukh",
      }),
    ).toBeInTheDocument();
    // The cancelled visit is not offered.
    expect(within(dialog.getByLabelText(/^Visit/)).getAllByRole("option")).toHaveLength(2);
    await userEvent.click(dialog.getByRole("button", { name: "Upload" }));
    expect(dialog.getByText("Choose a file.")).toBeInTheDocument();
    expect(dialog.getByText("Choose a type.")).toBeInTheDocument();
    await userEvent.selectOptions(dialog.getByLabelText(/^Type/), "Other");
    await choose(dialog, pdf("report.pdf"));
    fireEvent.change(dialog.getByLabelText(/^Document date/), { target: { value: "2027-01-01" } });
    await userEvent.click(dialog.getByRole("button", { name: "Upload" }));
    expect(dialog.getByText("Choose a day up to today.")).toBeInTheDocument();
    expect(links).toEqual([]);
  });

  it("sends a photo as a JPEG and a PDF as it is; the file name stays here", async () => {
    openAs(TAB, RECEPTION);
    const dialog = await openUpload();
    await choose(dialog, photo("Ramesh Patil.png"));
    await userEvent.type(dialog.getByLabelText(/^Name/), " Lipid panel ");
    await userEvent.selectOptions(dialog.getByLabelText(/^Type/), "Medical report");
    await userEvent.selectOptions(dialog.getByLabelText(/^Visit/), historyRow(8).id);
    await userEvent.click(dialog.getByRole("button", { name: "Upload" }));
    expect(await screen.findByText("Document saved")).toBeInTheDocument();
    expect(await screen.findByText("Lipid panel")).toBeInTheDocument();
    expect(links[0]).toMatchObject({ mimeType: "image/jpeg", patientId: RAMESH.id });
    expect(puts).toEqual([`${links[0]?.fileId} image/jpeg`]);
    expect(created).toEqual([
      {
        id: links[0]?.documentId,
        fileId: links[0]?.fileId,
        patientId: RAMESH.id,
        type: "medical_report",
        title: "Lipid panel",
        visitId: historyRow(8).id,
      },
    ]);
    expect(JSON.stringify([links, created])).not.toContain("png");

    const second = await openUpload();
    await choose(second, pdf("a.pdf"));
    await userEvent.selectOptions(second.getByLabelText(/^Type/), "Other");
    await userEvent.click(second.getByRole("button", { name: "Upload" }));
    await waitFor(() => expect(puts[1]).toMatch(/application\/pdf$/));
    expect(toJpeg).toHaveBeenCalledTimes(1);
  });

  it("saves what it can, says what failed, and sends only that again", async () => {
    storage = (n) =>
      n === 2 ? HttpResponse.error() : (new HttpResponse(null, { status: 200 }) as Response);
    openAs(TAB, RECEPTION);
    const dialog = await openUpload();
    await choose(dialog, photo("1.png"), photo("2.png"), photo("3.png"));
    // One name cannot fit several documents.
    expect(dialog.queryByLabelText(/^Name/)).toBeNull();
    await userEvent.selectOptions(dialog.getByLabelText(/^Type/), "Prescription");
    await userEvent.click(dialog.getByRole("button", { name: "Upload 3 files" }));
    expect(await dialog.findByText("1 file was not saved")).toBeInTheDocument();
    expect(dialog.getByText("2 files are saved.")).toBeInTheDocument();
    expect(dialog.getByText("The file didn't arrive. Upload it again.")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Try 1 file again" }));
    expect(await screen.findByText("3 documents saved")).toBeInTheDocument();
    expect(created).toHaveLength(3);
    // The same document, but a new file: what was stored can never be written over.
    const [, failed] = links;
    const again = links.at(-1);
    expect(links).toHaveLength(4);
    expect(links.slice(0, 3).map((l) => l.documentId)).toContain(again?.documentId);
    expect(again?.fileId).not.toBe(failed?.fileId);
  });

  it("only confirms again when the file has arrived already", async () => {
    let attempts = 0;
    server.use(
      mockApi.post("/v1/documents", ({ body }) => {
        attempts += 1;
        created.push(body as CreateDocumentRequest);
        return attempts === 1 ? problem("internal_error", 500) : document(1);
      }),
    );
    openAs(TAB, RECEPTION);
    const dialog = await openUpload();
    await choose(dialog, photo("1.png"));
    await userEvent.selectOptions(dialog.getByLabelText(/^Type/), "Prescription");
    await userEvent.click(dialog.getByRole("button", { name: "Upload" }));
    await userEvent.click(await dialog.findByRole("button", { name: "Try 1 file again" }));
    expect(await screen.findByText("Document saved")).toBeInTheDocument();
    expect(puts).toHaveLength(1);
    expect(created[1]).toEqual(created[0]);
  });

  it("refuses a file that is not what it says, before anything is sent", async () => {
    openAs(TAB, RECEPTION);
    const dialog = await openUpload();
    await choose(dialog, new File(["MZ program"], "scan.png", { type: "image/png" }));
    await userEvent.selectOptions(dialog.getByLabelText(/^Type/), "Prescription");
    await userEvent.click(dialog.getByRole("button", { name: "Upload" }));
    expect(await dialog.findByText(/This file can't be used/)).toBeInTheDocument();
    expect(links).toEqual([]);
    await userEvent.click(dialog.getByRole("button", { name: "Remove scan.png" }));
    expect(dialog.queryByText("scan.png")).toBeNull();
  });

  it("takes ten files at a time and says so", async () => {
    openAs(TAB, RECEPTION);
    const dialog = await openUpload();
    await choose(dialog, ...Array.from({ length: 12 }, (_, i) => photo(`${i}.png`)));
    expect(
      within(dialog.getByRole("list", { name: "Files" })).getAllByRole("listitem"),
    ).toHaveLength(10);
    expect(dialog.getByText(/Only 10 files at a time/)).toBeInTheDocument();
  });

  it("asks before it is closed while files are on their way", async () => {
    let arrive: () => void = () => undefined;
    storage = () =>
      new Promise<Response>((resolve) => {
        arrive = () => resolve(new HttpResponse(null, { status: 200 }));
      });
    openAs(TAB, RECEPTION);
    const dialog = await openUpload();
    await choose(dialog, photo("1.png"));
    await userEvent.selectOptions(dialog.getByLabelText(/^Type/), "Prescription");
    await userEvent.click(dialog.getByRole("button", { name: "Upload" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByText("Stop uploading?")).toBeInTheDocument();
    await click("Keep uploading");
    expect(screen.queryByText("Stop uploading?")).toBeNull();
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    await click("Stop");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    arrive();
    expect(created).toEqual([]);
  });
});

describe("the Documents tab", () => {
  it("lists them, with what is not known said so", async () => {
    documents = [LIPID, RX, ECG];
    openAs(TAB, DOCTOR);
    const rows = await screen.findAllByRole("listitem");
    const [lipid, rx, ecg] = rows.map((row) => within(row));
    expect(lipid?.getByRole("link", { name: "VIS-1988" })).toBeInTheDocument();
    expect(
      lipid?.getByText("Document date 10 Nov 2026 · uploaded 12 Nov 2026 by Priya Nair"),
    ).toBeInTheDocument();
    expect(rx?.getAllByText("Prescription")).toHaveLength(2);
    expect(rx?.getByText(/^Date unknown/)).toBeInTheDocument();
    expect(ecg?.getByText("Not linked to a visit")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Documents/ })).toHaveTextContent("3");
    expect(screen.queryByRole("button", { name: /made in error/ })).toBeNull();
  });

  it("shows a photo, its earlier file and its history, and reads each file once", async () => {
    documents = [LIPID];
    const older = { ...LIPID.file, id: id(2150) };
    const detail: DocumentDetail = {
      ...LIPID,
      file: { ...LIPID.file, versionNumber: 2 },
      files: [{ ...LIPID.file, versionNumber: 2 }, older],
      events: [
        {
          id: id(2160),
          kind: "corrected",
          at: "2026-11-13T06:00:00.000Z",
          actorName: "Dr. Rajesh Kulkarni",
          from: { type: "other", title: "Lipid panel" },
          to: { type: "medical_report", title: "Lipid panel", visitNumber: 1988 },
        },
      ],
    };
    const opened: (string | null)[] = [];
    server.use(
      mockApi.get("/v1/documents/{documentId}", () => detail),
      mockApi.get("/v1/documents/{documentId}/url", ({ request }) => {
        const query = new URL(request.url).searchParams;
        opened.push(query.get("fileId"));
        return {
          signedUrl: `${STORAGE}/${query.get("download") ? "download" : "show"}`,
          mimeType: "image/jpeg" as const,
          expiresAt: "2026-12-25T05:01:00.000Z",
        };
      }),
      http.get(`${STORAGE}/show`, () => HttpResponse.arrayBuffer(new ArrayBuffer(4))),
    );
    openAs(TAB, DOCTOR);
    await click("Preview: Lipid panel");
    const dialog = await inDialog();
    expect(await dialog.findByRole("img", { name: "Lipid panel" })).toHaveAttribute(
      "src",
      "blob:shown",
    );
    expect(dialog.getByText("Type: Other → Medical report")).toBeInTheDocument();
    expect(dialog.getByText("Visit: none → VIS-1988")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "View: Version 1" }));
    await waitFor(() => expect(opened).toEqual([LIPID.file.id, older.id]));
    await userEvent.click(dialog.getByRole("button", { name: "Download" }));
    await waitFor(() => expect(startDownload).toHaveBeenCalledWith(`${STORAGE}/download`));
    expect(opened.at(-1)).toBe(older.id);
    await userEvent.click(dialog.getByRole("button", { name: "Close" }));
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it("a PDF opens in the browser's own viewer", async () => {
    const file = { ...LIPID.file, mimeType: "application/pdf" as const };
    documents = [{ ...LIPID, file }];
    server.use(
      mockApi.get("/v1/documents/{documentId}", { ...LIPID, file, files: [file], events: [] }),
      mockApi.get("/v1/documents/{documentId}/url", {
        signedUrl: `${STORAGE}/show`,
        mimeType: "application/pdf",
        expiresAt: "2026-12-25T05:01:00.000Z",
      }),
      http.get(`${STORAGE}/show`, () => HttpResponse.arrayBuffer(new ArrayBuffer(4))),
    );
    openAs(TAB, DOCTOR);
    await click("Preview: Lipid panel");
    const link = await screen.findByRole("link", { name: "Open PDF" });
    await waitFor(() => expect(link).toHaveAttribute("href", "blob:shown"));
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("corrects only what was changed", async () => {
    documents = [LIPID];
    const bodies: unknown[] = [];
    server.use(
      mockApi.patch("/v1/documents/{documentId}", ({ body }) => {
        bodies.push(body);
        return bodies.length === 1 ? problem("stale_version", 409) : LIPID;
      }),
    );
    openAs(TAB, RECEPTION);
    const dialog = await pick("Lipid panel", "Correct details");
    await userEvent.selectOptions(dialog.getByLabelText(/^Visit/), "Not linked to a visit");
    fireEvent.change(dialog.getByLabelText(/^Document date/), { target: { value: "2026-11-09" } });
    documents = [{ ...LIPID, version: 9 }];
    const save = dialog.getByRole("button", { name: "Save details" });
    await userEvent.click(save);
    expect(await dialog.findByText(/changed by someone else/)).toBeInTheDocument();
    await waitFor(() => expect(save).toBeEnabled());
    await userEvent.click(save);
    expect(await screen.findByText("Lipid panel saved")).toBeInTheDocument();
    expect(bodies).toEqual([
      { expectedVersion: 3, documentDate: "2026-11-09", visitId: null },
      { expectedVersion: 9, documentDate: "2026-11-09", visitId: null },
    ]);
  });

  it("replaces the file", async () => {
    documents = [LIPID];
    const bodies: unknown[] = [];
    server.use(
      mockApi.post("/v1/documents/{documentId}/files", ({ body }) => {
        bodies.push(body);
        return LIPID;
      }),
    );
    openAs(TAB, RECEPTION);
    const dialog = await pick("Lipid panel", "Replace file");
    const submit = dialog.getByRole("button", { name: "Replace file" });
    await userEvent.click(submit);
    expect(dialog.getByText("Choose a file.")).toBeInTheDocument();
    await choose(dialog, photo("better.png"));
    await userEvent.click(submit);
    expect(await screen.findByText("File of Lipid panel replaced")).toBeInTheDocument();
    expect(links[0]).toMatchObject({ documentId: LIPID.id, patientId: RAMESH.id });
    expect(bodies).toEqual([{ expectedVersion: 3, fileId: links[0]?.fileId }]);
  });

  it("marks one as an error with a reason; it can be found and restored", async () => {
    documents = [LIPID];
    const marked = vi.fn();
    server.use(
      mockApi.post("/v1/documents/{documentId}/mark-error", ({ body }) => {
        marked(body);
        documents = [];
        wrong = [WRONG];
        return { ...LIPID, version: 4 };
      }),
      mockApi.post("/v1/documents/{documentId}/restore", () => {
        documents = [LIPID];
        wrong = [];
        return LIPID;
      }),
    );
    openAs(TAB, RECEPTION);
    const dialog = await pick("Lipid panel", "Entered in error");
    const submit = dialog.getByRole("button", { name: "Mark as error" });
    await userEvent.click(submit);
    expect(dialog.getByText("Say what is wrong.")).toBeInTheDocument();
    await userEvent.type(dialog.getByLabelText(/^Reason/), "Another patient");
    await userEvent.click(submit);
    expect(await screen.findByText("Lipid panel marked as entered in error")).toBeInTheDocument();
    expect(marked).toHaveBeenCalledWith({ expectedVersion: 3, reason: "Another patient" });
    await click("Show 1 entry made in error");
    expect(
      await screen.findByText("Entered in error by Priya Nair, 24 Dec 2026: Another patient"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Preview/ })).toBeNull();
    await click("Restore: Someone else");
    expect(await screen.findByText("Lipid panel restored")).toBeInTheDocument();
    expect(await button("Preview: Lipid panel")).toBeInTheDocument();
  });
});

describe("where else documents show", () => {
  it("the overview sums up the patient", async () => {
    documents = [LIPID, RX];
    server.use(
      mockApi.get("/v1/patients/{patientId}/follow-ups", { items: [REVIEW], clinicDate: TODAY }),
    );
    openAs(`/patients/${RAMESH.id}`, RECEPTION);
    const strip = await screen.findByRole("region", { name: "Patient summary" });
    await waitFor(() =>
      expect(strip).toHaveTextContent(
        "Visits2Last completed visit12 Nov 2026Documents2Next follow-up25 Dec 2026Due today",
      ),
    );
  });

  it("a visit shows its own, other documents among the reports, and adds to itself", async () => {
    documents = [RX, ECG];
    server.use(mockApi.get("/v1/visits/{visitId}", () => ({ ...VISIT, canAddNote: false })));
    server.use(
      mockApi.get("/v1/patients/{patientId}/visits", {
        items: [historyRow(8, { id: VISIT.id, visitNumber: VISIT.visitNumber })],
        clinicDate: TODAY,
      }),
    );
    openAs(VISIT_PATH, DOCTOR);
    expect(await screen.findByText("ECG summary")).toBeInTheDocument();
    expect(screen.queryByText("No reports linked to this visit yet.")).toBeNull();
    await click("Add medical report");
    const dialog = await inDialog();
    expect(dialog.getByLabelText(/^Type/)).toHaveValue("medical_report");
    expect(dialog.getByLabelText(/^Visit/)).toHaveValue(VISIT.id);
    expect(dialog.queryByText(/never linked to today's visit/)).toBeNull();
  });

  it("the top of a visit adds any type to it", async () => {
    server.use(
      mockApi.get("/v1/visits/{visitId}", () => ({ ...VISIT, canAddNote: false })),
      mockApi.get("/v1/patients/{patientId}/visits", {
        items: [historyRow(8, { id: VISIT.id, visitNumber: VISIT.visitNumber })],
        clinicDate: TODAY,
      }),
    );
    openAs(VISIT_PATH, DOCTOR);
    const dialog = await openUpload();
    expect(dialog.getByLabelText(/^Type/)).toHaveDisplayValue("Choose a type");
    expect(dialog.getByLabelText(/^Visit/)).toHaveValue(VISIT.id);
  });

  it("a cancelled visit takes no documents", async () => {
    server.use(
      mockApi.get("/v1/visits/{visitId}", () => ({
        ...VISIT,
        status: "cancelled" as const,
        canAddNote: false,
      })),
    );
    openAs(VISIT_PATH, DOCTOR);
    expect(await screen.findByText("No prescription in this visit yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Upload document" })).toBeNull();
  });

  it("My queue says what is on file and what is due", async () => {
    documents = [LIPID, RX];
    server.use(
      mockApi.get("/v1/queues/mine", () => {
        const mine = myQueue();
        return {
          ...mine,
          queue: { ...mine.queue, consulting: { ...SUNITA, status: "consulting" as const } },
        };
      }),
      mockApi.get("/v1/patients/{patientId}/follow-ups", { items: [REVIEW], clinicDate: TODAY }),
    );
    openAs("/my-queue", DOCTOR);
    expect(
      await screen.findByText("2 on file · latest: Lipid panel, 10 Nov 2026"),
    ).toBeInTheDocument();
    expect(screen.getByText("BP and fasting sugar review")).toBeInTheDocument();
  });
});
