import {
  ClinicDate,
  type Document,
  type DocumentDetail,
  type PatientDocumentListQuery,
  type PatientDocumentListResponse,
} from "@oneswasth/shared";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { decodeCursor, pageOf } from "../../lib/cursor";
import { foundOr404 } from "../../lib/rows";
import { assertPatientExists } from "../queue";
import { toDocument, toDocumentEvent, toDocumentFile } from "./documents.mapper";
import * as repo from "./documents.repo";

/** More versions or history than this would not help anybody (BE-QRY-2). */
const MAX_HISTORY = 100;

async function withFiles(
  tx: Tx,
  clinicId: string,
  rows: readonly repo.DocumentRecord[],
): Promise<Document[]> {
  const ids = rows.map((d) => d.id);
  const files = ids.length > 0 ? await repo.selectCurrentFiles(tx, clinicId, ids) : [];
  const byDocument = new Map(files.map((f) => [f.documentId, f]));
  return rows.map((d) => {
    const file = byDocument.get(d.id);
    if (!file) {
      throw new Error("a document without a file"); // both are written in one transaction
    }
    return toDocument(d, file);
  });
}

/** A document as the screens show it, read back after a command. 404 for a foreign id. */
export async function loadDocument(tx: Tx, clinicId: string, id: string): Promise<Document> {
  const row = foundOr404(await repo.selectDocumentView(tx, clinicId, id));
  return foundOr404((await withFiles(tx, clinicId, [row]))[0]);
}

export function listPatientDocuments(
  ctx: ClinicCtx,
  patientId: string,
  query: PatientDocumentListQuery,
): Promise<PatientDocumentListResponse> {
  const before = query.cursor ? decodeCursor(query.cursor, ClinicDate) : undefined;
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    await assertPatientExists(tx, clinicId, patientId);
    const of = { patientId, visitId: query.visitId };
    const [rows, counts] = await Promise.all([
      repo.selectOfPatient(tx, clinicId, {
        ...of,
        inError: query.errors === "only",
        before,
        limit: query.limit + 1,
      }),
      repo.countOfPatient(tx, clinicId, of),
    ]);
    const page = pageOf(rows, query.limit, (d) => d.sortDate);
    return { ...page, items: await withFiles(tx, clinicId, page.items), ...counts };
  });
}

/** A document with every version of its file and its history. */
export function getDocument(ctx: ClinicCtx, id: string): Promise<DocumentDetail> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const document = await loadDocument(tx, clinicId, id);
    const [files, events] = await Promise.all([
      repo.selectFiles(tx, clinicId, id, MAX_HISTORY),
      repo.selectEvents(tx, clinicId, id, MAX_HISTORY),
    ]);
    return {
      ...document,
      files: files.map(toDocumentFile),
      events: events.reverse().map(toDocumentEvent),
    };
  });
}
