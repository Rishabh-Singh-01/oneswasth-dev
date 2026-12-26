import { type Document, newId } from "@oneswasth/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app";
import { loadApiEnv } from "../../src/config/env";
import { createAuthClient } from "../../src/lib/supabase-auth";
import { createStorageClient } from "../../src/lib/supabase-storage";
import { createPlatform } from "../../src/modules/platform";
import { URLS } from "./env";
import { documentKit, removeFilesOf, SAMPLES, storageAdmin } from "./helpers/document-kit";
import { problem, type QueueClinic } from "./helpers/queue-kit";
import { useApiSuite } from "./helpers/suite";

const suite = useApiSuite();
const kit = documentKit(suite);
const { act, confirm, correct, create, queue, requestUrl, upload, uploadReplacement } = kit;
const { call, patient, queued } = queue;

/** Nothing listens there. */
const unreachableStorage = createStorageClient({
  url: "http://127.0.0.1:1",
  publishableKey: URLS.publishableKey,
  password: URLS.storagePassword,
  auth: createAuthClient({ url: URLS.supabaseUrl, publishableKey: URLS.publishableKey }),
});

let c: QueueClinic;
beforeEach(async () => {
  c = await queue.seedClinic();
});
afterEach(() => removeFilesOf(c.id));

const newIds = async () => ({ patientId: await patient(c), documentId: newId(), fileId: newId() });
const confirmIds = (ids: { patientId: string; documentId: string; fileId: string }) =>
  confirm(c, { id: ids.documentId, fileId: ids.fileId, patientId: ids.patientId });
const open = (id: string, query = "") =>
  call(c, "GET", `/documents/${id}/url${query}`, undefined, "drA");
const bytesAt = async (url: string) => Buffer.from(await (await fetch(url)).arrayBuffer());
const rowsOf = (clinicId: string) =>
  suite.fx.admin`select id from app.documents where clinic_id = ${clinicId}`;

describe("uploading", () => {
  it("keeps the file, its type and size, and opens it with a link", async () => {
    const visit = await queued(c);
    const d = await create(c, {
      patientId: visit.patient.id,
      visitId: visit.id,
      type: "medical_report",
      title: "Lipid panel",
      documentDate: "2026-01-31",
    });
    expect(d).toMatchObject({
      type: "medical_report",
      title: "Lipid panel",
      documentDate: "2026-01-31",
      visit: { id: visit.id, visitNumber: visit.visitNumber },
      file: {
        versionNumber: 1,
        mimeType: "image/jpeg",
        sizeBytes: 12,
        uploadedBy: "User reception",
      },
      version: 1,
    });
    const link = await open(d.id);
    expect(link.json().mimeType).toBe("image/jpeg");
    expect(await bytesAt(link.json().signedUrl)).toEqual(SAMPLES["image/jpeg"]);
    const history = (await call(c, "GET", `/patients/${d.patientId}/visits`)).json().items;
    expect(history[0].documents).toEqual({ prescriptions: 0, medicalReports: 1, others: 0 });
  });

  it.each(["image/png", "image/webp", "application/pdf"] as const)("takes %s", async (mimeType) => {
    expect((await create(c, {}, { mimeType })).file.mimeType).toBe(mimeType);
  });

  it("without a visit or date it says so, and never guesses today's visit", async () => {
    const visit = await queued(c);
    const d = await create(c, { patientId: visit.patient.id });
    expect([d.visit, d.documentDate, d.title]).toEqual([undefined, undefined, undefined]);
  });

  it("nothing is recorded until the file is there", async () => {
    const ids = await newIds();
    expect((await requestUrl(c, ids)).statusCode).toBe(200);
    expect(problem(await confirmIds(ids))).toEqual([409, "upload_missing"]);
    expect(await rowsOf(c.id)).toHaveLength(0);
  });

  it("a retried confirm, also two at once, makes one document", async () => {
    const ids = await newIds();
    await upload(c, ids);
    const both = await Promise.all([confirmIds(ids), confirmIds(ids)]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([200, 201]);
    expect((await confirmIds(ids)).statusCode).toBe(200);
    expect(await rowsOf(c.id)).toHaveLength(1);
    const other = await confirm(c, {
      id: ids.documentId,
      fileId: newId(),
      patientId: await patient(c),
    });
    expect(problem(other)).toEqual([400, "validation_failed"]);
    expect(problem(await requestUrl(c, ids))).toEqual([400, "validation_failed"]);
  });

  it("refuses a program named as a photo, another type than declared, and a cacheable file", async () => {
    const cases = [
      { bytes: Buffer.from("MZ\u0090\u0000made up program", "latin1") },
      { bytes: SAMPLES["application/pdf"] },
      { headers: { "cache-control": "max-age=3600" } },
    ];
    for (const file of cases) {
      const ids = await newIds();
      await upload(c, ids, file);
      expect(problem(await confirmIds(ids))).toEqual([400, "file_invalid"]);
    }
    expect(await rowsOf(c.id)).toHaveLength(0);
  });

  it("refuses other types and sizes before the upload", async () => {
    const ids = await newIds();
    const ask = (over: object) =>
      call(c, "POST", "/documents/upload-url", {
        ...ids,
        mimeType: "image/jpeg",
        sizeBytes: 12,
        ...over,
      });
    for (const over of [
      { mimeType: "text/html" },
      { sizeBytes: 10 * 1024 * 1024 + 1 },
      { sizeBytes: 0 },
      { path: "clinic/x" },
    ]) {
      expect(problem(await ask(over))).toEqual([400, "validation_failed"]);
    }
  });

  it("refuses another patient's visit and a date in the future", async () => {
    const visit = await queued(c);
    const ids = await newIds();
    await upload(c, ids);
    const base = { id: ids.documentId, fileId: ids.fileId, patientId: ids.patientId };
    for (const over of [{ visitId: visit.id }, { documentDate: "2099-01-01" }]) {
      expect(problem(await confirm(c, { ...base, ...over }))).toEqual([400, "validation_failed"]);
    }
  });

  it("answers 503 while Storage cannot be reached, and records nothing", async () => {
    const app = await buildApp(
      loadApiEnv({
        APP_ENV: "local",
        LOG_LEVEL: "silent",
        DATABASE_URL_API: URLS.api,
        SUPABASE_URL: URLS.supabaseUrl,
        SUPABASE_PUBLISHABLE_KEY: URLS.publishableKey,
        SUPABASE_STORAGE_PASSWORD: URLS.storagePassword,
      }),
      { storage: unreachableStorage },
    );
    const ids = await newIds();
    const res = await app.inject({
      method: "POST",
      url: "/v1/documents",
      headers: { authorization: `Bearer ${c.users.reception.token}` },
      payload: { id: ids.documentId, fileId: ids.fileId, patientId: ids.patientId, type: "other" },
    });
    expect(problem(res)).toEqual([503, "service_unavailable"]);
    expect(await rowsOf(c.id)).toHaveLength(0);
  });
});

describe("correcting", () => {
  it("changes the details and keeps both values in the history; the file stays", async () => {
    const visit = await queued(c);
    const d = await create(c, { patientId: visit.patient.id, title: "Old name" });
    const changed = await correct(c, d, {
      type: "medical_report",
      title: null,
      documentDate: "2025-05-01",
      visitId: visit.id,
    });
    expect(changed.json()).toMatchObject({
      type: "medical_report",
      documentDate: "2025-05-01",
      visit: { id: visit.id },
      file: d.file,
      uploadedAt: d.uploadedAt,
      version: 2,
    });
    expect(changed.json().title).toBeUndefined();
    const detail = (await call(c, "GET", `/documents/${d.id}`)).json();
    expect(detail.events).toMatchObject([
      {
        kind: "corrected",
        from: { type: "prescription", title: "Old name" },
        to: { type: "medical_report", documentDate: "2025-05-01", visitNumber: visit.visitNumber },
      },
    ]);
    expect(problem(await correct(c, d, { type: "other" }))).toEqual([409, "stale_version"]);
    const same = await correct(c, changed.json(), { type: "medical_report" });
    expect(same.json().version).toBe(2);
  });

  it("refuses another patient's visit and a future date", async () => {
    const d = await create(c);
    for (const body of [{ visitId: (await queued(c)).id }, { documentDate: "2099-01-01" }]) {
      expect(problem(await correct(c, d, body))).toEqual([400, "validation_failed"]);
    }
  });
});

describe("replacing the file", () => {
  it("shows the new one and keeps the earlier one, which still opens", async () => {
    const d = await create(c);
    const fileId = await uploadReplacement(c, d, { mimeType: "application/pdf" });
    const replaced = await act(c, d, "files", { fileId });
    expect(replaced.json()).toMatchObject({
      file: { id: fileId, versionNumber: 2, mimeType: "application/pdf" },
      uploadedAt: d.uploadedAt,
      version: 2,
    });
    expect((await act(c, d, "files", { fileId })).json().version).toBe(2); // a retry
    const detail = (await call(c, "GET", `/documents/${d.id}`)).json();
    expect(detail.files.map((f: { versionNumber: number }) => f.versionNumber)).toEqual([2, 1]);
    const [now, before] = [await open(d.id), await open(d.id, `?fileId=${d.file.id}`)];
    expect(await bytesAt(now.json().signedUrl)).toEqual(SAMPLES["application/pdf"]);
    expect(await bytesAt(before.json().signedUrl)).toEqual(SAMPLES["image/jpeg"]);
  });

  it("two at once: one wins, the other is told; a missing file changes nothing", async () => {
    const d = await create(c);
    expect(problem(await act(c, d, "files", { fileId: newId() }))).toEqual([409, "upload_missing"]);
    const files = [await uploadReplacement(c, d), await uploadReplacement(c, d)];
    const both = await Promise.all(files.map((fileId) => act(c, d, "files", { fileId })));
    expect(both.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    const detail = (await call(c, "GET", `/documents/${d.id}`)).json();
    expect(detail.files).toHaveLength(2);
  });

  it("another document's file is not found", async () => {
    const [d, other] = [await create(c), await create(c)];
    expect(problem(await open(d.id, `?fileId=${other.file.id}`))).toEqual([404, "not_found"]);
  });
});

describe("entered in error", () => {
  const list = async (patientId: string, query = "") =>
    (await call(c, "GET", `/patients/${patientId}/documents${query}`)).json();

  it("leaves the list, cannot be opened or changed, and comes back when restored", async () => {
    const d = await create(c);
    const marked = (await act(c, d, "mark-error", { reason: "Wrong patient" }, "drB")).json();
    expect(marked.error).toMatchObject({ by: "User drB", reason: "Wrong patient" });
    expect(await list(d.patientId)).toMatchObject({ items: [], count: 0, errorCount: 1 });
    expect((await list(d.patientId, "?errors=only")).items).toMatchObject([{ id: d.id }]);
    const refused = [
      await open(d.id),
      await correct(c, marked, { type: "other" }),
      await act(c, marked, "files", { fileId: await uploadReplacement(c, d) }),
      await act(c, marked, "mark-error", { reason: "Again" }),
    ];
    for (const res of refused) {
      expect(problem(res)).toEqual([409, "invalid_transition"]);
    }
    const restored = (await act(c, marked, "restore")).json();
    expect(restored.error).toBeUndefined();
    expect((await open(d.id)).statusCode).toBe(200);
    expect((await list(d.patientId)).items).toMatchObject([{ id: d.id }]);
    expect(problem(await act(c, restored, "restore"))).toEqual([409, "invalid_transition"]);
  });

  it("needs a reason", async () => {
    const d = await create(c);
    expect(problem(await act(c, d, "mark-error"))).toEqual([400, "validation_failed"]);
  });
});

describe("lists", () => {
  it("newest document first, by visit when asked, in pages", async () => {
    const visit = await queued(c);
    const patientId = visit.patient.id;
    const old = await create(c, { patientId, documentDate: "2020-01-01" });
    const undated = await create(c, { patientId, visitId: visit.id }); // counts as of today
    const middle = await create(c, { patientId, documentDate: "2024-01-01", type: "other" });
    const first = (await call(c, "GET", `/patients/${patientId}/documents?limit=2`)).json();
    expect(first.items.map((d: Document) => d.id)).toEqual([undated.id, middle.id]);
    expect([first.count, first.errorCount]).toEqual([3, 0]);
    const url = `/patients/${patientId}/documents?limit=2&cursor=${first.nextCursor}`;
    const second = (await call(c, "GET", url)).json();
    expect([second.items.map((d: Document) => d.id), second.nextCursor]).toEqual([
      [old.id],
      undefined,
    ]);
    const ofVisit = (
      await call(c, "GET", `/patients/${patientId}/documents?visitId=${visit.id}`)
    ).json();
    expect([ofVisit.items.length, ofVisit.count]).toEqual([1, 1]);
  });
});

describe("privacy", () => {
  it("a download is named by type and date; every opening is audited, no text is", async () => {
    const d = await create(c, { title: "SECRET-TITLE", documentDate: "2026-02-03" });
    const { signedUrl } = (await open(d.id, "?download=true")).json();
    const disposition = (await fetch(signedUrl)).headers.get("content-disposition");
    expect(disposition).toContain("prescription-2026-02-03.jpg");
    expect(signedUrl).not.toContain("SECRET");
    const corrected = (await correct(c, d, { title: "SECRET-NEW" })).json();
    await act(c, corrected, "mark-error", { reason: "SECRET-REASON" });
    const rows = await suite.fx.admin`select action, before, after from app.audit_events
      where entity_id = ${d.id} order by id`;
    expect(rows.map((r) => r.action)).toEqual([
      "document.uploaded",
      "document.viewed",
      "document.corrected",
      "document.marked_error",
    ]);
    const signals = await suite.fx.admin`select payload from realtime.messages
      where topic = ${`clinic:${c.id}`} and payload->>'entity' = 'document'`;
    expect(signals).toHaveLength(3);
    expect(JSON.stringify([rows, signals])).not.toMatch(/SECRET|token=/);
  });
});

describe("left-over files (documents:sweep)", () => {
  const platform = createPlatform({
    auth: createAuthClient({ url: URLS.supabaseUrl, secretKey: URLS.secretKey }).admin,
  });

  it("finds only files no document has and that are over a day old; never another database's", async () => {
    const d = await create(c);
    await act(c, d, "files", { fileId: await uploadReplacement(c, d) }); // both files are in use
    const ids = await newIds();
    await upload(c, ids);
    const objects = await storageAdmin.listFiles(`clinic/${c.id}/`);
    expect(objects).toHaveLength(3);
    const elsewhere = { path: `clinic/${newId()}/patient/x/y/z`, createdAt: new Date(0) };
    const find = (now: Date) =>
      platform.findLeftOverFiles({ objects: [...objects, elsewhere], now });
    expect(await find(new Date())).toEqual({ leftOver: [], unknown: [elsewhere.path] });
    const { leftOver } = await find(new Date(Date.now() + 25 * 60 * 60 * 1000));
    expect(leftOver).toEqual([
      `clinic/${c.id}/patient/${ids.patientId}/${ids.documentId}/${ids.fileId}`,
    ]);
    await storageAdmin.deleteFiles(leftOver);
    expect(await storageAdmin.listFiles(`clinic/${c.id}/`)).toHaveLength(2);
  });
});
