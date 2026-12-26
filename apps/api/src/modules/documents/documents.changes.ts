import {
  type CorrectDocumentRequest,
  type Document,
  type MarkDocumentErrorRequest,
  newId,
  type RestoreDocumentRequest,
} from "@oneswasth/shared";
import { sendSignal } from "../../db/live-signal";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { actorOf, assertVersion, definedFields, hasChanges } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { clinicDateOf } from "../clinic";
import { assertVisitOfPatient } from "../queue";
import { loadDocument } from "./documents.lists";
import * as repo from "./documents.repo";
import { assertNotFuture } from "./documents.rules";

type EventInput = Omit<Parameters<typeof repo.insertEvent>[1], "id" | "clinicId" | "actorId">;

/** Appends to the document's history. */
export async function recordDocumentEvent(tx: Tx, ctx: ClinicCtx, event: EventInput) {
  await repo.insertEvent(tx, {
    id: newId(),
    clinicId: ctx.clinicId,
    actorId: actorOf(ctx),
    ...event,
  });
}

/** One entered in error stays as it is until somebody restores it. */
export function assertNotInError(document: Pick<repo.DocumentRow, "errorAt">): void {
  if (document.errorAt) {
    throw new AppError("invalid_transition", { detail: "The document was entered in error" });
  }
}

type Facts = Pick<repo.DocumentRow, "type" | "title" | "documentDate" | "visitId">;

async function recordCorrection(
  tx: Tx,
  ctx: ClinicCtx,
  documentId: string,
  { before, after }: { before: Facts; after: Facts },
) {
  await recordDocumentEvent(tx, ctx, {
    documentId,
    kind: "corrected",
    fromType: before.type,
    toType: after.type,
    fromTitle: before.title,
    toTitle: after.title,
    fromDate: before.documentDate,
    toDate: after.documentDate,
    fromVisitId: before.visitId,
    toVisitId: after.visitId,
  });
  const { title: titleBefore, ...factsBefore } = before;
  const { title: titleAfter, ...factsAfter } = after;
  await recordAudit(tx, ctx, {
    action: "document.corrected",
    entityType: "document",
    entityId: documentId,
    before: factsBefore,
    after: { ...factsAfter, ...(titleBefore === titleAfter ? {} : { titleChanged: true }) },
  });
}

/** Corrects what is recorded about a document. The file and the upload date never change. */
export function correctDocument(
  ctx: ClinicCtx,
  documentId: string,
  body: CorrectDocumentRequest,
): Promise<Document> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const { expectedVersion, ...patch } = body;
    const document = foundOr404(await repo.lockDocument(tx, clinicId, documentId));
    assertVersion(document.version, expectedVersion);
    assertNotInError(document);
    if (patch.visitId) {
      await assertVisitOfPatient(tx, clinicId, patch.visitId, document.patientId);
    }
    assertNotFuture(patch.documentDate, await clinicDateOf(tx, clinicId));
    const { type, title, documentDate, visitId } = document;
    const before: Facts = { type, title, documentDate, visitId };
    const after: Facts = { ...before, ...definedFields(patch) };
    if (hasChanges(before, after)) {
      const uploadDay = foundOr404(await repo.selectDayOf(tx, clinicId, document.createdAt)).day;
      const sortDate = after.documentDate ?? uploadDay;
      await repo.updateDocument(tx, document, actorOf(ctx), { ...after, sortDate });
      await recordCorrection(tx, ctx, documentId, { before, after });
      await sendSignal(tx, "document", documentId);
    }
    return loadDocument(tx, clinicId, documentId);
  });
}

/** Takes it out of the normal list. Nothing is deleted. */
export function markDocumentError(
  ctx: ClinicCtx,
  documentId: string,
  { expectedVersion, reason }: MarkDocumentErrorRequest,
): Promise<Document> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const document = foundOr404(await repo.lockDocument(tx, clinicId, documentId));
    assertVersion(document.version, expectedVersion);
    assertNotInError(document);
    const userId = actorOf(ctx);
    await repo.updateDocument(tx, document, userId, {
      errorAt: new Date(),
      errorBy: userId,
      errorReason: reason,
    });
    await recordDocumentEvent(tx, ctx, { documentId, kind: "marked_error", reason });
    await recordAudit(tx, ctx, {
      action: "document.marked_error",
      entityType: "document",
      entityId: documentId,
    });
    await sendSignal(tx, "document", documentId);
    return loadDocument(tx, clinicId, documentId);
  });
}

export function restoreDocument(
  ctx: ClinicCtx,
  documentId: string,
  { expectedVersion }: RestoreDocumentRequest,
): Promise<Document> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const document = foundOr404(await repo.lockDocument(tx, clinicId, documentId));
    assertVersion(document.version, expectedVersion);
    if (!document.errorAt) {
      throw new AppError("invalid_transition", { detail: "The document is not in error" });
    }
    const cleared = { errorAt: null, errorBy: null, errorReason: null };
    await repo.updateDocument(tx, document, actorOf(ctx), cleared);
    await recordDocumentEvent(tx, ctx, { documentId, kind: "restored" });
    await recordAudit(tx, ctx, {
      action: "document.restored",
      entityType: "document",
      entityId: documentId,
    });
    await sendSignal(tx, "document", documentId);
    return loadDocument(tx, clinicId, documentId);
  });
}
