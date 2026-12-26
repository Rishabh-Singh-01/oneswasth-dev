import {
  acceptsNotes,
  type PatientVisitListQuery,
  type PatientVisitListResponse,
  type VisitDetail,
} from "@oneswasth/shared";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { decodeCursor, NumberKey, pageOf } from "../../lib/cursor";
import { foundOr404 } from "../../lib/rows";
import { clinicDateOf } from "../clinic";
import { documentCountsOf } from "../documents";
import { nextFollowUpsFrom } from "../follow-up-links";
import { assertPatientExists, loadVisit, ownDoctorIdOf } from "../queue";
import { toNote, toPatientVisit } from "./visits.mapper";
import * as repo from "./visits.repo";

/** A visit with its notes, for reception and every doctor of the clinic. */
export function getVisit(ctx: ClinicCtx, visitId: string): Promise<VisitDetail> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const access = foundOr404(await repo.selectVisitAccess(tx, clinicId, visitId));
    const [visit, notes, own] = await Promise.all([
      clinicDateOf(tx, clinicId).then((today) => loadVisit(tx, clinicId, visitId, today)),
      repo.selectNotes(tx, clinicId, visitId),
      ownDoctorIdOf(tx, ctx),
    ]);
    return {
      ...visit,
      ...(access.cancelReason ? { cancelReason: access.cancelReason } : {}),
      notes: notes.map(toNote),
      canAddNote: own !== undefined && own === access.doctorId && acceptsNotes(access.status),
      serverTime: new Date().toISOString(),
    };
  });
}

export function listPatientVisits(
  ctx: ClinicCtx,
  patientId: string,
  query: PatientVisitListQuery,
): Promise<PatientVisitListResponse> {
  const beforeNumber = query.cursor ? decodeCursor(query.cursor, NumberKey).sortKey : undefined;
  const showsClinical = ctx.roles.includes("doctor");
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    await assertPatientExists(tx, clinicId, patientId);
    const rows = await repo.selectPatientVisits(tx, clinicId, {
      patientId,
      status: query.status,
      beforeNumber,
      limit: query.limit + 1,
    });
    const page = pageOf(rows, query.limit, (v) => String(v.visitNumber));
    const today = await clinicDateOf(tx, clinicId);
    const ids = page.items.map((v) => v.id);
    const [summaries, documentsOf, followUps] = await Promise.all([
      ids.length > 0 ? repo.selectNoteSummaries(tx, clinicId, ids) : [],
      documentCountsOf(tx, clinicId, ids),
      nextFollowUpsFrom(tx, clinicId, ids, today),
    ]);
    const notesByVisit = new Map(summaries.map((s) => [s.visitId, s]));
    return {
      ...page,
      items: page.items.map((v) =>
        toPatientVisit(
          v,
          {
            notes: notesByVisit.get(v.id),
            documents: documentsOf(v.id),
            followUp: followUps.get(v.id),
          },
          { showsClinical },
        ),
      ),
      clinicDate: today,
    };
  });
}
