import type { AttentionReason } from "@oneswasth/shared";
import { sendSignal } from "../../db/live-signal";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { hasChanges } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { doctorDayOf, loadRules } from "./calendar.day";
import * as repo from "./calendar.repo";
import { flagAfter, misfitOf } from "./calendar.slots";

type RefreshScope = {
  /** The clinic's date. */
  today: string;
  /** Only this doctor's appointments; all of the clinic's without it. */
  doctorId?: string;
  /** Only today's, for a change that ends with the day. */
  onlyToday?: boolean;
};

type Flag = Pick<repo.AppointmentRow, "attentionReason" | "keptReason">;
type FlagChange = { id: string; flag: Flag };

/** Expected patients whose flag no longer matches the rules. */
async function findChanges(tx: Tx, clinicId: string, scope: RefreshScope): Promise<FlagChange[]> {
  const { today, doctorId, onlyToday } = scope;
  const coming = await repo.lockComing(tx, clinicId, {
    doctorId,
    date: onlyToday ? today : undefined,
  });
  if (coming.length === 0) {
    return [];
  }
  const rules = await loadRules(tx, clinicId, { today, doctorId });
  return coming.flatMap((a) => {
    const day = doctorDayOf(rules, a.doctorId, a.clinicDate);
    const before = { attentionReason: a.attentionReason, keptReason: a.keptReason };
    const flag = day ? flagAfter(before, misfitOf(day, a)) : before;
    return hasChanges(before, flag) ? [{ id: a.id, flag }] : [];
  });
}

/** One UPDATE per different flag, however many appointments there are. */
async function saveChanges(tx: Tx, clinicId: string, changes: readonly FlagChange[]) {
  const groups = new Map<string, { flag: Flag; ids: string[] }>();
  for (const { id, flag } of changes) {
    const key = `${flag.attentionReason}:${flag.keptReason}`;
    const group = groups.get(key) ?? { flag, ids: [] };
    group.ids.push(id);
    groups.set(key, group);
  }
  for (const { flag, ids } of groups.values()) {
    await repo.updateFlags(tx, clinicId, ids, flag);
  }
}

const idsByReason = (changes: readonly FlagChange[]) => {
  const result: Partial<Record<AttentionReason | "cleared", string[]>> = {};
  for (const { id, flag } of changes) {
    const key = flag.attentionReason ?? "cleared";
    result[key] = [...(result[key] ?? []), id];
  }
  return result;
};

/**
 * After a change of hours, schedule, leave or availability: flags the expected patients who no
 * longer fit, and clears the flags that are over. Nothing is cancelled or moved. Call it last, in
 * the transaction of the change and with its lock on the clinic or the doctor.
 */
export async function refreshFlags(tx: Tx, ctx: ClinicCtx, scope: RefreshScope): Promise<void> {
  const { clinicId } = ctx;
  const changes = await findChanges(tx, clinicId, scope);
  if (changes.length === 0) {
    return;
  }
  await saveChanges(tx, clinicId, changes);
  const entityId = scope.doctorId ?? clinicId;
  await recordAudit(tx, ctx, {
    action: "appointment.flagged",
    entityType: scope.doctorId ? "doctor" : "clinic",
    entityId,
    after: idsByReason(changes),
  });
  await sendSignal(tx, "appointment", entityId, scope.doctorId ?? null);
}
