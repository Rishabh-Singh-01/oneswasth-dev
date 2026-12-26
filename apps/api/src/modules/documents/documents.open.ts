import type { DocumentMimeType, DocumentUrlQuery, DocumentUrlResponse } from "@oneswasth/shared";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { foundOr404 } from "../../lib/rows";
import { recordAudit } from "../audit";
import { assertNotInError } from "./documents.changes";
import * as repo from "./documents.repo";
import type { DocumentStorage } from "./documents.storage";

/** How long a link opens the file. Anyone who has it can use it, so not longer (ADR §7). */
const LINK_SECONDS = 60;

const EXTENSIONS: Record<DocumentMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/**
 * A short-lived link to one file. Who opened which document is kept in the audit log, written
 * before the link exists. The download is named by type and date: the title is health data and the
 * name is a part of the link.
 */
export async function openDocument(
  ctx: ClinicCtx,
  storage: DocumentStorage,
  { documentId, fileId, download }: DocumentUrlQuery & { documentId: string },
): Promise<DocumentUrlResponse> {
  const { document, file } = await withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const found = foundOr404(await repo.selectDocumentView(tx, clinicId, documentId));
    assertNotInError(found);
    const wanted = foundOr404(await repo.selectFile(tx, clinicId, { documentId, fileId }));
    await recordAudit(tx, ctx, {
      action: "document.viewed",
      entityType: "document",
      entityId: documentId,
      after: { fileId: wanted.id, versionNumber: wanted.versionNumber },
    });
    return { document: found, file: wanted };
  });
  const expiresAt = new Date(Date.now() + LINK_SECONDS * 1000).toISOString();
  const name = `${document.type.replace("_", "-")}-${document.sortDate}.${EXTENSIONS[file.mimeType]}`;
  const signedUrl = await storage.createDownloadUrl(file.storagePath, {
    expiresInSeconds: LINK_SECONDS,
    ...(download ? { downloadName: name } : {}),
  });
  return { signedUrl, mimeType: file.mimeType, expiresAt };
}
