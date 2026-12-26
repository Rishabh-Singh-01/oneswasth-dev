import { DOCUMENT_MAX_BYTES, newId, sniffDocumentType } from "@oneswasth/shared";
import { ApiError, api, unwrap } from "../../lib/api/client";
import { toJpeg } from "../../lib/image";

/** Files go straight between the browser and Storage, on links the API gives for one file each. */

const HEAD_BYTES = 12;
const unusable = () => new ApiError("file_invalid", 400);

/** Photos as smaller JPEGs, a PDF as it is. Refuses anything else, whatever its name says. */
async function prepareFile(file: Blob): Promise<Blob> {
  const type = sniffDocumentType(new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer()));
  if (!type) {
    throw unusable();
  }
  const ready =
    type === "application/pdf"
      ? file.slice(0, file.size, type)
      : await toJpeg(file).catch(() => Promise.reject(unusable()));
  if (ready.size > DOCUMENT_MAX_BYTES) {
    throw unusable();
  }
  return ready;
}

/**
 * Stores one file and returns its id; the document exists only once the API has confirmed it.
 * Every attempt takes a new id: a stored file can never be written over.
 */
export async function storeFile(
  { patientId, documentId, file }: { patientId: string; documentId: string; file: Blob },
  signal: AbortSignal,
): Promise<string> {
  const blob = await prepareFile(file);
  const fileId = newId();
  const { signedUrl, headers } = await unwrap(
    api.POST("/v1/documents/upload-url", {
      body: {
        patientId,
        documentId,
        fileId,
        mimeType: blob.type === "application/pdf" ? "application/pdf" : "image/jpeg",
        sizeBytes: blob.size,
      },
      signal,
    }),
  );
  const answer = await fetch(signedUrl, { method: "PUT", headers, body: blob, signal }).catch(
    () => undefined,
  );
  if (!answer?.ok) {
    throw new ApiError("upload_missing", answer?.status ?? 0);
  }
  return fileId;
}

/** `no-store`: the browser must not keep a medical document on the computer (SEC-CACHE-1). */
export async function readFile(
  documentId: string,
  fileId: string,
  signal: AbortSignal,
): Promise<Blob> {
  const { signedUrl } = await documentLink(documentId, { fileId }, signal);
  const answer = await fetch(signedUrl, { cache: "no-store", signal }).catch(() => undefined);
  if (!answer?.ok) {
    throw new ApiError("service_unavailable", 0);
  }
  return answer.blob();
}

/** A link that opens one file for a minute. */
export const documentLink = (
  documentId: string,
  query: { fileId: string; download?: "true" },
  signal?: AbortSignal,
) =>
  unwrap(
    api.GET("/v1/documents/{documentId}/url", {
      params: { path: { documentId }, query },
      ...(signal ? { signal } : {}),
    }),
  );
