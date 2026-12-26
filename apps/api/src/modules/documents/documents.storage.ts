import {
  type CreateUploadUrlRequest,
  DOCUMENT_MAX_BYTES,
  DocumentMimeType,
  sniffDocumentType,
  type UploadUrlResponse,
} from "@oneswasth/shared";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { idInUse } from "../../lib/service-utils";
import { isAlreadyStored, type StorageClient } from "../../lib/supabase-storage";
import { assertPatientExists } from "../queue";

/** What the module needs of Storage; injected, so tests can stand in for it (BE-LAYER-3). */
export type DocumentStorage = StorageClient;

/** Stored with the file, so that no browser or proxy keeps a copy (SEC-CACHE-1). */
const CACHE_CONTROL = "no-store";

type FileIds = { clinicId: string; patientId: string; documentId: string; fileId: string };

/** Where a file is kept. Always built here from ids: a path is never taken from a request. */
export const storagePathOf = ({ clinicId, patientId, documentId, fileId }: FileIds): string =>
  `clinic/${clinicId}/patient/${patientId}/${documentId}/${fileId}`;

/** Where the browser may put one file, once. Nothing is written to the database yet. */
export async function createUploadUrl(
  ctx: ClinicCtx,
  storage: DocumentStorage,
  body: CreateUploadUrlRequest,
): Promise<UploadUrlResponse> {
  const { clinicId } = ctx;
  const { mimeType, sizeBytes: _checkedByTheContract, ...ids } = body;
  await withClinicTx(ctx, (tx) => assertPatientExists(tx, clinicId, ids.patientId));
  try {
    const signedUrl = await storage.createUploadUrl(storagePathOf({ clinicId, ...ids }));
    return { signedUrl, headers: { "content-type": mimeType, "cache-control": CACHE_CONTROL } };
  } catch (err) {
    throw isAlreadyStored(err) ? idInUse() : err;
  }
}

/**
 * Looks at what was really uploaded: size, type, and the first bytes, so that a renamed program is
 * not kept as a report. Never call it inside a transaction (BE-TX-2).
 */
export async function checkUpload(
  storage: DocumentStorage,
  path: string,
): Promise<{ mimeType: DocumentMimeType; sizeBytes: number }> {
  const file = await storage.findFile(path);
  if (!file) {
    throw new AppError("upload_missing");
  }
  const mimeType = DocumentMimeType.safeParse(file.contentType);
  const isValid =
    mimeType.success &&
    sniffDocumentType(file.head) === mimeType.data &&
    file.sizeBytes <= DOCUMENT_MAX_BYTES &&
    file.cacheControl === CACHE_CONTROL;
  if (!isValid) {
    throw new AppError("file_invalid");
  }
  return { mimeType: mimeType.data, sizeBytes: file.sizeBytes };
}
