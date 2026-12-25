import type { MyQueueResponse, QueueBoard, QueueVisit } from "@oneswasth/shared";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { foundOr404 } from "../../lib/rows";
import { actorOf } from "../../lib/service-utils";
import { clinicDateOf } from "../clinic";
import { selectClosure } from "./queue.day.repo";
import { selectDoctors, selectOwnDoctorId } from "./queue.doctors.repo";
import { toClosure, toDoctorQueue, toQueueVisit } from "./queue.mapper";
import * as repo from "./queue.repo";

const MS_PER_MIN = 60_000;

async function loadDay(tx: Tx, clinicId: string, today: string) {
  const closure = await selectClosure(tx, clinicId, today);
  return {
    clinicDate: today,
    serverTime: new Date().toISOString(),
    ...(closure ? { closure: toClosure(closure) } : {}),
  };
}

const endedAt = (v: QueueVisit): string => v.completedAt ?? v.cancelledAt ?? "";

export function getBoard(ctx: ClinicCtx): Promise<QueueBoard> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const today = await clinicDateOf(tx, clinicId);
    const [day, doctors, ofToday, earlier] = await Promise.all([
      loadDay(tx, clinicId, today),
      selectDoctors(tx, clinicId, today),
      repo.selectVisitsOfDay(tx, clinicId, today),
      repo.selectOpenVisitsBefore(tx, clinicId, today),
    ]);
    const view = (v: repo.VisitView) => toQueueVisit(v, today);
    return {
      ...day,
      doctors: doctors
        .map((d) => toDoctorQueue(d, ofToday, today))
        // A deactivated doctor stays while patients are still in their queue.
        .filter((d) => d.isActive || d.consulting || d.waiting.length > 0),
      arrived: ofToday.filter((v) => v.status === "registered").map(view),
      // Oldest first: numbers only go up.
      earlier: earlier.map(view).sort((a, b) => a.visitNumber - b.visitNumber),
      finished: ofToday
        .filter((v) => v.status === "completed" || v.status === "cancelled")
        .map(view)
        .sort((a, b) => endedAt(b).localeCompare(endedAt(a))),
    };
  });
}

/** Whole minutes of the average consultation; `undefined` when none has ended. */
function averageConsultMin(visits: readonly repo.VisitView[]): number | undefined {
  const lengths = visits.flatMap((v) =>
    v.status === "completed" && v.consultingAt && v.completedAt
      ? [v.completedAt.getTime() - v.consultingAt.getTime()]
      : [],
  );
  if (lengths.length === 0) {
    return undefined;
  }
  const total = lengths.reduce((sum, ms) => sum + ms, 0);
  return Math.round(total / lengths.length / MS_PER_MIN);
}

export function getMyQueue(ctx: ClinicCtx): Promise<MyQueueResponse> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const today = await clinicDateOf(tx, clinicId);
    const own = foundOr404(await selectOwnDoctorId(tx, clinicId, actorOf(ctx)));
    const [day, doctors, visits] = await Promise.all([
      loadDay(tx, clinicId, today),
      selectDoctors(tx, clinicId, today, own.id),
      repo.selectVisitsOfDay(tx, clinicId, today, own.id),
    ]);
    const average = averageConsultMin(visits);
    return {
      ...day,
      queue: toDoctorQueue(foundOr404(doctors[0]), visits, today),
      ...(average === undefined ? {} : { averageConsultMin: average }),
    };
  });
}

/** A visit as the screens show it, read back after a command. */
export async function loadVisit(
  tx: Tx,
  clinicId: string,
  visitId: string,
  today: string,
): Promise<QueueVisit> {
  return toQueueVisit(foundOr404(await repo.selectVisitView(tx, clinicId, visitId)), today);
}
