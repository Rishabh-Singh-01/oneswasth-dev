import {
  type CreateDocumentRequest,
  type Document,
  type DocumentMimeType,
  newId,
  type UploadUrlResponse,
} from "@oneswasth/shared";
import { expect } from "vitest";
import { createStorageAdmin } from "../../../src/lib/supabase-storage-admin";
import { URLS } from "../env";
import { type QueueClinic, type QueueUser, queueKit } from "./queue-kit";
import type { useApiSuite } from "./suite";

/** The smallest files that pass for what they claim to be. */
export const SAMPLES = {
  "image/jpeg": Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]),
  "image/png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]),
  "image/webp": Buffer.from("RIFF\u0010\u0000\u0000\u0000WEBPVP8 ", "latin1"),
  "application/pdf": Buffer.from("%PDF-1.7\n%made up\n"),
} satisfies Record<DocumentMimeType, Buffer>;

export const storageAdmin = createStorageAdmin({
  url: URLS.supabaseUrl,
  secretKey: URLS.secretKey,
});

/** Removes what a clinic of a test uploaded; its rows go with the fixtures. */
export const removeFilesOf = async (clinicId: string) =>
  storageAdmin.deleteFiles(
    (await storageAdmin.listFiles(`clinic/${clinicId}/`)).map((f) => f.path),
  );

type FileInput = { mimeType?: DocumentMimeType; bytes?: Buffer; headers?: Record<string, string> };

/** What the document suites share: the three steps of an upload, as the browser takes them. */
export function documentKit(suite: ReturnType<typeof useApiSuite>) {
  const queue = queueKit(suite);
  const { call } = queue;

  const requestUrl = (
    c: QueueClinic,
    ids: { patientId: string; documentId: string; fileId: string },
    mimeType: DocumentMimeType = "image/jpeg",
  ) => call(c, "POST", "/documents/upload-url", { ...ids, mimeType, sizeBytes: 12 });

  /** Puts a file in Storage; no document has it yet. */
  async function upload(
    c: QueueClinic,
    ids: { patientId: string; documentId: string; fileId: string },
    { mimeType = "image/jpeg", bytes = SAMPLES[mimeType], headers = {} }: FileInput = {},
  ) {
    const res = await requestUrl(c, ids, mimeType);
    expect(res.statusCode).toBe(200);
    const target = res.json() as UploadUrlResponse;
    const put = await fetch(target.signedUrl, {
      method: "PUT",
      headers: { ...target.headers, ...headers },
      body: Uint8Array.from(bytes),
    });
    expect(put.status).toBe(200);
  }

  const confirm = (
    c: QueueClinic,
    body: Pick<CreateDocumentRequest, "id" | "fileId" | "patientId"> & object,
    who: QueueUser = "reception",
  ) => call(c, "POST", "/documents", { type: "prescription", ...body }, who);

  /** All three steps. */
  async function create(
    c: QueueClinic,
    over: Partial<CreateDocumentRequest> = {},
    file: FileInput = {},
  ): Promise<Document> {
    const patientId = over.patientId ?? (await queue.patient(c));
    const [id, fileId] = [newId(), newId()];
    await upload(c, { patientId, documentId: id, fileId }, file);
    const res = await confirm(c, { id, fileId, ...over, patientId });
    expect([res.statusCode, res.json().code]).toEqual([201, undefined]);
    return res.json();
  }

  async function uploadReplacement(c: QueueClinic, d: Document, file: FileInput = {}) {
    const fileId = newId();
    await upload(c, { patientId: d.patientId, documentId: d.id, fileId }, file);
    return fileId;
  }

  const act = (
    c: QueueClinic,
    d: Pick<Document, "id" | "version">,
    action: "files" | "mark-error" | "restore",
    body: object = {},
    who: QueueUser = "reception",
  ) =>
    call(c, "POST", `/documents/${d.id}/${action}`, { expectedVersion: d.version, ...body }, who);

  const correct = (c: QueueClinic, d: Pick<Document, "id" | "version">, body: object) =>
    suite.app.inject({
      method: "PATCH",
      url: `/v1/documents/${d.id}`,
      headers: { authorization: `Bearer ${c.users.reception.token}` },
      payload: { expectedVersion: d.version, ...body },
    });

  return { queue, requestUrl, upload, confirm, create, uploadReplacement, act, correct };
}
