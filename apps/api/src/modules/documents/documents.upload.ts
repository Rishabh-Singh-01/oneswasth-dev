import type {
  CreateDocumentRequest,
  Document,
  ReplaceDocumentFileRequest,
} from "@oneswasth/shared";
import { sendSignal } from "../../db/live-signal";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { foundOr404 } from "../../lib/rows";
import { actorOf, assertVersion, definedFields, idInUse } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { clinicDateOf } from "../clinic";
import { assertPatientExists, assertVisitOfPatient } from "../queue";
import { assertNotInError, recordDocumentEvent } from "./documents.changes";
import { loadDocument } from "./documents.lists";
import * as repo from "./documents.repo";
import { assertNotFuture } from "./documents.rules";
import { checkUpload, type DocumentStorage, storagePathOf } from "./documents.storage";

/** The document of an earlier attempt with the same id. */
async function findCreated(tx: Tx, clinicId: string, body: CreateDocumentRequest) {
  const existing = await repo.selectDocumentView(tx, clinicId, body.id);
  if (existing && existing.patientId !== body.patientId) {
    throw idInUse();
  }
  return existing ? loadDocument(tx, clinicId, body.id) : undefined;
}

type CheckedFile = Awaited<ReturnType<typeof checkUpload>> & { storagePath: string };

/** False when the same request, sent twice at once, has just created it. */
async function insertNew(
  tx: Tx,
  ctx: ClinicCtx,
  body: CreateDocumentRequest,
  file: CheckedFile,
): Promise<boolean> {
  const { clinicId } = ctx;
  const { id, fileId, patientId, visitId, type, documentDate } = body;
  const uploadedBy = actorOf(ctx);
  const inserted = await repo.insertDocument(tx, {
    id,
    clinicId,
    patientId,
    visitId: visitId ?? null,
    type,
    title: body.title ?? null,
    documentDate: documentDate ?? null,
    sortDate: documentDate ?? (await clinicDateOf(tx, clinicId)),
    createdBy: uploadedBy,
  });
  if (!inserted) {
    if (await findCreated(tx, clinicId, body)) {
      return false;
    }
    throw idInUse();
  }
  const stored = await repo.insertFile(tx, {
    id: fileId,
    clinicId,
    documentId: id,
    versionNumber: 1,
    ...file,
    uploadedBy,
  });
  if (!stored) {
    throw idInUse();
  }
  await recordAudit(tx, ctx, {
    action: "document.uploaded",
    entityType: "document",
    entityId: id,
    after: definedFields({ patientId, visitId, type, documentDate, fileId }),
  });
  await sendSignal(tx, "document", id);
  return true;
}

/**
 * Confirms an upload: only now does the document exist. The file is looked at between two short
 * transactions. `created` is false for a retry of the same id.
 */
export async function createDocument(
  ctx: ClinicCtx,
  storage: DocumentStorage,
  body: CreateDocumentRequest,
): Promise<{ document: Document; created: boolean }> {
  const { clinicId } = ctx;
  const { id: documentId, fileId, patientId, visitId } = body;
  const earlier = await withClinicTx(ctx, async (tx) => {
    await assertPatientExists(tx, clinicId, patientId);
    if (visitId) {
      await assertVisitOfPatient(tx, clinicId, visitId, patientId);
    }
    assertNotFuture(body.documentDate, await clinicDateOf(tx, clinicId));
    return findCreated(tx, clinicId, body);
  });
  if (earlier) {
    return { document: earlier, created: false };
  }
  const storagePath = storagePathOf({ clinicId, patientId, documentId, fileId });
  const file = { ...(await checkUpload(storage, storagePath)), storagePath };
  return withClinicTx(ctx, async (tx) => {
    const created = await insertNew(tx, ctx, body, file);
    return { document: await loadDocument(tx, clinicId, documentId), created };
  });
}

/** Puts a new file in place of the current one, which is kept as an earlier version. */
export async function replaceDocumentFile(
  ctx: ClinicCtx,
  storage: DocumentStorage,
  { documentId, ...body }: ReplaceDocumentFileRequest & { documentId: string },
): Promise<Document> {
  const { clinicId } = ctx;
  const { fileId } = body;
  const seen = await withClinicTx(ctx, async (tx) => {
    const { patientId } = foundOr404(await repo.selectDocumentView(tx, clinicId, documentId));
    const done = await repo.selectFile(tx, clinicId, { documentId, fileId });
    return { patientId, retried: done ? await loadDocument(tx, clinicId, documentId) : undefined };
  });
  if (seen.retried) {
    return seen.retried;
  }
  const { patientId } = seen;
  const storagePath = storagePathOf({ clinicId, patientId, documentId, fileId });
  const file = { ...(await checkUpload(storage, storagePath)), storagePath };
  return withClinicTx(ctx, async (tx) => {
    const document = foundOr404(await repo.lockDocument(tx, clinicId, documentId));
    assertVersion(document.version, body.expectedVersion);
    assertNotInError(document);
    const { versionNumber } = foundOr404(await repo.selectFile(tx, clinicId, { documentId }));
    const inserted = await repo.insertFile(tx, {
      id: fileId,
      clinicId,
      documentId,
      versionNumber: versionNumber + 1,
      ...file,
      uploadedBy: actorOf(ctx),
    });
    if (!inserted) {
      throw idInUse();
    }
    await repo.updateDocument(tx, document, actorOf(ctx), {});
    await recordDocumentEvent(tx, ctx, { documentId, kind: "replaced" });
    await recordAudit(tx, ctx, {
      action: "document.replaced",
      entityType: "document",
      entityId: documentId,
      after: { fileId, versionNumber: versionNumber + 1 },
    });
    await sendSignal(tx, "document", documentId);
    return loadDocument(tx, clinicId, documentId);
  });
}
