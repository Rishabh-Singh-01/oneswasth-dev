import type { ClinicDayClosure, CloseClinicDayRequest } from "@oneswasth/shared";
import { sendSignal } from "../../db/live-signal";
import type { UnresolvedSnapshot } from "../../db/schema";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { actorOf, idInUse } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { listExpected } from "../calendar";
import { clinicDateOf } from "../clinic";
import * as repo from "./queue.day.repo";
import { lockCounter, withQueueTx } from "./queue.locks";
import { toClosure } from "./queue.mapper";

/** What is still open on the day, by status: ids only. */
async function loadUnresolved(tx: Tx, clinicId: string, date: string): Promise<UnresolvedSnapshot> {
  const [rows, expected] = await Promise.all([
    repo.selectOpenOfDay(tx, clinicId, date),
    listExpected(tx, clinicId, date),
  ]);
  const idsOf = (status: string) => rows.filter((r) => r.status === status).map((r) => r.id);
  return {
    registered: idsOf("registered"),
    waiting: idsOf("waiting"),
    consulting: idsOf("consulting"),
    appointments: expected.map((a) => a.id),
  };
}

const countsOf = (s: UnresolvedSnapshot) => ({
  registered: s.registered.length,
  waiting: s.waiting.length,
  consulting: s.consulting.length,
  appointments: s.appointments?.length ?? 0,
});

/**
 * Closes the clinic day. Open visits and patients who have not arrived never stop it: they are
 * noted and stay as they are.
 */
export function closeDay(
  ctx: ClinicCtx,
  body: CloseClinicDayRequest,
): Promise<{ closure: ClinicDayClosure; created: boolean }> {
  return withQueueTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    await lockCounter(tx, clinicId);
    const today = await clinicDateOf(tx, clinicId);
    const current = await repo.selectClosure(tx, clinicId, today);
    if (current) {
      if (current.id === body.id) {
        return { closure: toClosure(current), created: false };
      }
      throw new AppError("invalid_transition", { detail: "The clinic day is already closed" });
    }
    const unresolved = await loadUnresolved(tx, clinicId, today);
    const inserted = await repo.insertClosure(tx, {
      id: body.id,
      clinicId,
      clinicDate: today,
      closedBy: actorOf(ctx),
      unresolvedSnapshot: unresolved,
    });
    if (!inserted) {
      throw idInUse();
    }
    await recordAudit(tx, ctx, {
      action: "clinic_day.closed",
      entityType: "clinic_day",
      entityId: body.id,
      after: { clinicDate: today, unresolved: countsOf(unresolved) },
    });
    await sendSignal(tx, "clinic_day", body.id);
    return {
      closure: toClosure(foundOr404(await repo.selectClosure(tx, clinicId, today))),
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
    const current = await repo.selectClosure(tx, clinicId, today);
    if (!current || current.id !== closureId) {
      throw new AppError("stale_version", { detail: "The clinic day is not closed by this entry" });
    }
    const reopenedAt = new Date();
    await repo.updateReopened(tx, clinicId, closureId, { reopenedAt, reopenedBy: actorOf(ctx) });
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
