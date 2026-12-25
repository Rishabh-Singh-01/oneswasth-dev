import {
  type ClinicDayClosure,
  type CloseClinicDayRequest,
  OPEN_VISIT_STATUSES,
} from "@oneswasth/shared";
import { and, eq, inArray } from "drizzle-orm";
import { clinicDayClosures, type UnresolvedSnapshot, visits } from "../../db/schema";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { firstRow, foundOr404 } from "../../lib/rows";
import { actorOf } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { clinicDateOf } from "../clinic";
import { sendSignal } from "./queue.changes";
import { lockCounter, selectClosure, withQueueTx } from "./queue.locks";
import { toClosure } from "./queue.mapper";

/** What is still open on the day, by status: ids only. */
async function loadUnresolved(tx: Tx, clinicId: string, date: string): Promise<UnresolvedSnapshot> {
  const rows = await tx
    .select({ id: visits.id, status: visits.status })
    .from(visits)
    .where(
      and(
        eq(visits.clinicId, clinicId),
        eq(visits.clinicDate, date),
        inArray(visits.status, OPEN_VISIT_STATUSES),
      ),
    );
  const idsOf = (status: string) => rows.filter((r) => r.status === status).map((r) => r.id);
  return {
    registered: idsOf("registered"),
    waiting: idsOf("waiting"),
    consulting: idsOf("consulting"),
  };
}

const countsOf = (s: UnresolvedSnapshot) => ({
  registered: s.registered.length,
  waiting: s.waiting.length,
  consulting: s.consulting.length,
});

/** Closes the clinic day. Open visits never stop it: they are noted and stay as they are. */
export function closeDay(
  ctx: ClinicCtx,
  body: CloseClinicDayRequest,
): Promise<{ closure: ClinicDayClosure; created: boolean }> {
  return withQueueTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    await lockCounter(tx, clinicId);
    const today = await clinicDateOf(tx, clinicId);
    const current = await selectClosure(tx, clinicId, today);
    if (current) {
      if (current.id === body.id) {
        return { closure: toClosure(current), created: false };
      }
      throw new AppError("invalid_transition", { detail: "The clinic day is already closed" });
    }
    const unresolved = await loadUnresolved(tx, clinicId, today);
    const inserted = await tx
      .insert(clinicDayClosures)
      .values({
        id: body.id,
        clinicId,
        clinicDate: today,
        closedBy: actorOf(ctx),
        unresolvedSnapshot: unresolved,
      })
      .onConflictDoNothing({ target: clinicDayClosures.id })
      .returning({ id: clinicDayClosures.id })
      .then(firstRow);
    if (!inserted) {
      throw new AppError("validation_failed", { detail: "The id is already in use" });
    }
    await recordAudit(tx, ctx, {
      action: "clinic_day.closed",
      entityType: "clinic_day",
      entityId: body.id,
      after: { clinicDate: today, unresolved: countsOf(unresolved) },
    });
    await sendSignal(tx, "clinic_day", body.id);
    return {
      closure: toClosure(foundOr404(await selectClosure(tx, clinicId, today))),
      created: true,
    };
  });
}

/** Opens today again. The closure stays in the history; closing later adds a new one. */
export function reopenDay(ctx: ClinicCtx, closureId: string): Promise<ClinicDayClosure> {
  return withQueueTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    await lockCounter(tx, clinicId);
    const today = await clinicDateOf(tx, clinicId);
    const current = await selectClosure(tx, clinicId, today);
    if (!current || current.id !== closureId) {
      throw new AppError("stale_version", { detail: "The clinic day is not closed by this entry" });
    }
    const reopenedAt = new Date();
    await tx
      .update(clinicDayClosures)
      .set({ reopenedAt, reopenedBy: actorOf(ctx) })
      .where(and(eq(clinicDayClosures.clinicId, clinicId), eq(clinicDayClosures.id, closureId)));
    await recordAudit(tx, ctx, {
      action: "clinic_day.reopened",
      entityType: "clinic_day",
      entityId: closureId,
      after: { clinicDate: today },
    });
    await sendSignal(tx, "clinic_day", closureId);
    return toClosure({ ...current, reopenedAt });
  });
}
