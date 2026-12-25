import { type AddNoteRequest, acceptsNotes, type ConsultationNote } from "@oneswasth/shared";
import { sendSignal } from "../../db/live-signal";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { idInUse } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { ownDoctorIdOf } from "../queue";
import { toNote } from "./visits.mapper";
import * as repo from "./visits.repo";

/**
 * Adds a note to the caller's own visit: the original, or an amendment below what is there. The
 * visit's row lock (the only lock taken, BE-TX-3) gives entries their number one after another and
 * keeps the status and the doctor as they were checked. The visit's version stays: nothing that
 * reception's screens act on has changed.
 */
export function addNote(
  ctx: ClinicCtx,
  visitId: string,
  body: AddNoteRequest,
): Promise<{ note: ConsultationNote; created: boolean }> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const visit = foundOr404(await repo.lockVisitAccess(tx, clinicId, visitId));
    const own = await ownDoctorIdOf(tx, ctx);

    // A retry gets its answer, also when the visit has moved on since the first try.
    const existing = await repo.selectNote(tx, clinicId, body.id);
    if (existing) {
      if (existing.visitId !== visitId || existing.doctorId !== own) {
        throw idInUse();
      }
      return { note: toNote(existing), created: false };
    }
    if (!own || own !== visit.doctorId) {
      throw new AppError("forbidden", { detail: "Another doctor's visit" });
    }
    if (!acceptsNotes(visit.status)) {
      throw new AppError("invalid_transition", { detail: `The visit is ${visit.status}` });
    }

    const entryNumber = (await repo.selectLastEntryNumber(tx, clinicId, visitId)) + 1;
    const row = { id: body.id, clinicId, visitId, doctorId: own, entryNumber, body: body.body };
    if (!(await repo.insertNote(tx, row))) {
      throw idInUse();
    }
    await recordAudit(tx, ctx, {
      action: "consultation_note.added",
      entityType: "consultation_note",
      entityId: body.id,
      after: { visitId, entryNumber },
    });
    await sendSignal(tx, "visit", visitId, visit.doctorId);
    return {
      note: toNote(foundOr404(await repo.selectNote(tx, clinicId, body.id))),
      created: true,
    };
  });
}
