import type { CreateVisitRequest } from "@oneswasth/shared";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { actorOf, assertVersion } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { selectLatestStatusEvent } from "./queue.events.repo";
import { selectOpenVisitsOfPatient, updateVisit, type VisitRow } from "./queue.repo";
import { fieldsFor, recordStatusEvents } from "./queue.status";

/**
 * The visit left open on an earlier day that has to end before a new one starts, if any. A patient
 * who already has an open visit today cannot get a second one.
 */
export async function earlierVisitToResolve(
  tx: Tx,
  clinicId: string,
  body: CreateVisitRequest,
  today: string,
): Promise<VisitRow | undefined> {
  const open = await selectOpenVisitsOfPatient(tx, clinicId, body.patientId, body.id);
  if (open.some((v) => v.clinicDate === today)) {
    throw new AppError("duplicate_active_visit", { detail: "The patient has an open visit today" });
  }
  const chosen = open.find((v) => v.id === body.resolveEarlier?.visitId);
  if (body.resolveEarlier && !chosen) {
    throw new AppError("stale_version", { detail: "The earlier visit is no longer open" });
  }
  // `registered` is not active (PROJECT_SUMMARY §4.4): an old arrival does not block a new one.
  if (open.some((v) => v.status !== "registered" && v.id !== chosen?.id)) {
    throw new AppError("duplicate_active_visit", {
      detail: "The patient has an open visit from an earlier day",
    });
  }
  return chosen;
}

/** Ends an earlier day's visit the way reception says it ended. */
export async function resolveEarlier(
  tx: Tx,
  ctx: ClinicCtx,
  visit: VisitRow,
  resolution: NonNullable<CreateVisitRequest["resolveEarlier"]>,
): Promise<void> {
  assertVersion(visit.version, resolution.expectedVersion);
  const { to } = resolution;
  if (visit.status === "registered" && to === "completed") {
    throw new AppError("invalid_transition", { detail: "The patient was never in a queue" });
  }
  // Ending it is a correction unless it is a normal step that was only late.
  const isNormal =
    (visit.status === "consulting" && to === "completed") ||
    (visit.status !== "consulting" && to === "cancelled");
  const latest = await selectLatestStatusEvent(tx, ctx.clinicId, visit.id);
  await updateVisit(tx, visit, actorOf(ctx), fieldsFor(visit, to, new Date()));
  await recordStatusEvents(tx, ctx, [
    { visit, to, ...(isNormal || !latest ? {} : { corrects: latest.id }) },
  ]);
  await recordAudit(tx, ctx, {
    action: isNormal ? `visit.${to}` : "visit.corrected",
    entityType: "visit",
    entityId: visit.id,
    before: { status: visit.status },
    after: { status: to },
  });
}
