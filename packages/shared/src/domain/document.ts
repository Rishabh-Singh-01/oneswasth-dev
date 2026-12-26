import { z } from "zod";

export const DocumentType = z.enum(["prescription", "medical_report", "other"]);
export type DocumentType = z.infer<typeof DocumentType>;

/** The file types that are stored. A photo is turned into a JPEG before it is uploaded. */
export const DocumentMimeType = z.enum([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);
export type DocumentMimeType = z.infer<typeof DocumentMimeType>;

/** The bucket has the same limit (`bootstrap.sql`). */
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

/** How many files can be chosen at once; each becomes its own document. */
export const DOCUMENTS_PER_UPLOAD_MAX = 10;

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
const startsWith = (head: Uint8Array, bytes: readonly number[], at = 0) =>
  bytes.every((byte, i) => head[at + i] === byte);

/** What a file is by its first bytes (12 are enough), whatever its name or declared type says. */
export function sniffDocumentType(head: Uint8Array): DocumentMimeType | undefined {
  if (startsWith(head, [0xff, 0xd8, 0xff])) {
    return "image/jpeg";
  }
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  if (startsWith(head, ascii("RIFF")) && startsWith(head, ascii("WEBP"), 8)) {
    return "image/webp";
  }
  return startsWith(head, ascii("%PDF-")) ? "application/pdf" : undefined;
}
