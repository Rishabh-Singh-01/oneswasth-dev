import {
  ClinicDate,
  type FollowUp,
  type FollowUpCountResponse,
  type FollowUpDetail,
  type FollowUpListQuery,
  type FollowUpListResponse,
  type MyFollowUpsQuery,
  type PatientFollowUpListQuery,
  type PatientFollowUpListResponse,
} from "@oneswasth/shared";
import { z } from "zod";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { decodeCursor, NumberKey, pageOf } from "../../lib/cursor";
import { foundOr404 } from "../../lib/rows";
import { clinicDateOf } from "../clinic";
import { assertPatientExists, ownDoctorIdOf } from "../queue";
import { toFollowUp, toFollowUpEvent } from "./follow-ups.mapper";
import * as repo from "./follow-ups.repo";

/** More history than this would not help anybody (BE-QRY-2). */
const MAX_EVENTS = 100;

/** The closing time as a cursor carries it. */
const ClosedKey = z.iso.datetime().transform((v) => new Date(v));

/** Rows as the API shows them, each with its latest phone call. */
async function withCalls(
  tx: Tx,
  clinicId: string,
  rows: readonly repo.FollowUpRecord[],
  today: string,
): Promise<FollowUp[]> {
  const ids = rows.map((f) => f.id);
  const calls = ids.length > 0 ? await repo.selectLastCalls(tx, clinicId, ids) : [];
  const byFollowUp = new Map(calls.map((c) => [c.followUpId, c]));
  return rows.map((f) => toFollowUp(f, byFollowUp.get(f.id), today));
}

/** A follow-up as the screens show it, read back after a command. 404 for a foreign id. */
export async function loadFollowUp(
  tx: Tx,
  clinicId: string,
  id: string,
  today: string,
): Promise<FollowUp> {
  const row = foundOr404(await repo.selectFollowUpView(tx, clinicId, id));
  return foundOr404((await withCalls(tx, clinicId, [row], today))[0]);
}

function selectPage(
  tx: Tx,
  clinicId: string,
  query: MyFollowUpsQuery,
  filter: { doctorId: repo.DoctorFilter; today: string },
) {
  const { view, cursor } = query;
  const limit = query.limit + 1;
  if (view === "due" || view === "upcoming") {
    const after = cursor ? decodeCursor(cursor, ClinicDate) : undefined;
    return repo.selectActive(tx, clinicId, { ...filter, view, after, limit });
  }
  const before = cursor ? decodeCursor(cursor, ClosedKey) : undefined;
  return repo.selectClosed(tx, clinicId, { ...filter, view, before, limit });
}

async function listView(
  tx: Tx,
  clinicId: string,
  query: MyFollowUpsQuery,
  doctorId: repo.DoctorFilter,
): Promise<FollowUpListResponse> {
  const today = await clinicDateOf(tx, clinicId);
  const [rows, counts] = await Promise.all([
    selectPage(tx, clinicId, query, { doctorId, today }),
    repo.countActive(tx, clinicId, doctorId, today),
  ]);
  const page = pageOf(rows, query.limit, (f) =>
    f.status === "active" ? f.dueDate : f.updatedAt.toISOString(),
  );
  return {
    ...page,
    items: await withCalls(tx, clinicId, page.items, today),
    clinicDate: today,
    counts,
  };
}

/** The whole clinic's, for reception. */
export const listFollowUps = (
  ctx: ClinicCtx,
  { doctorId, ...query }: FollowUpListQuery,
): Promise<FollowUpListResponse> =>
  withClinicTx(ctx, (tx) => listView(tx, ctx.clinicId, query, doctorId));

/** Those assigned to the signed-in doctor. */
export const listMyFollowUps = (
  ctx: ClinicCtx,
  query: MyFollowUpsQuery,
): Promise<FollowUpListResponse> =>
  withClinicTx(ctx, async (tx) =>
    listView(tx, ctx.clinicId, query, foundOr404(await ownDoctorIdOf(tx, ctx))),
  );

/** For the number in the navigation: the clinic's for reception, a doctor's own. */
export function getFollowUpCount(ctx: ClinicCtx): Promise<FollowUpCountResponse> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const doctorId = ctx.roles.includes("receptionist")
      ? undefined
      : foundOr404(await ownDoctorIdOf(tx, ctx));
    const today = await clinicDateOf(tx, clinicId);
    const { overdue, dueToday } = await repo.countActive(tx, clinicId, doctorId, today);
    return { due: overdue + dueToday };
  });
}

export function getFollowUp(ctx: ClinicCtx, id: string): Promise<FollowUpDetail> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const followUp = await loadFollowUp(tx, clinicId, id, await clinicDateOf(tx, clinicId));
    const events = await repo.selectEvents(tx, clinicId, id, MAX_EVENTS);
    return { ...followUp, events: events.reverse().map(toFollowUpEvent) };
  });
}

export function listPatientFollowUps(
  ctx: ClinicCtx,
  patientId: string,
  query: PatientFollowUpListQuery,
): Promise<PatientFollowUpListResponse> {
  const after = query.cursor ? decodeCursor(query.cursor, NumberKey) : undefined;
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    await assertPatientExists(tx, clinicId, patientId);
    const today = await clinicDateOf(tx, clinicId);
    const rows = await repo.selectOfPatient(tx, clinicId, {
      patientId,
      status: query.status,
      visitId: query.visitId,
      after,
      limit: query.limit + 1,
    });
    const page = pageOf(rows, query.limit, (f) => String(repo.patientSortKey(f)));
    return {
      ...page,
      items: await withCalls(tx, clinicId, page.items, today),
      clinicDate: today,
    };
  });
}
