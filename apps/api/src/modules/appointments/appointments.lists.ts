import type {
  AppointmentDayQuery,
  AppointmentDayResponse,
  AttentionListQuery,
  AttentionListResponse,
  MyAppointmentsQuery,
  MyAppointmentsResponse,
} from "@oneswasth/shared";
import { z } from "zod";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { decodeCursor, pageOf } from "../../lib/cursor";
import { foundOr404 } from "../../lib/rows";
import { clinicDateOf } from "../clinic";
import { ownDoctorIdOf } from "../queue";
import * as repo from "./appointments.repo";
import { withVisits } from "./appointments.view";

/** The start time as a cursor carries it. */
const StartKey = z.iso.datetime().transform((v) => new Date(v));

const positionOf = (cursor: string | undefined) =>
  cursor ? decodeCursor(cursor, StartKey) : undefined;

const startOf = (a: repo.AppointmentView) => a.startsAt.toISOString();

export function getAppointmentDay(
  ctx: ClinicCtx,
  query: AppointmentDayQuery,
): Promise<AppointmentDayResponse> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const today = await clinicDateOf(tx, clinicId);
    const date = query.date ?? today;
    const [rows, attentionCount] = await Promise.all([
      repo.selectAppointmentsOfDay(tx, clinicId, date),
      repo.countNeedingAttention(tx, clinicId, today),
    ]);
    return {
      date,
      clinicDate: today,
      serverTime: new Date().toISOString(),
      items: await withVisits(tx, clinicId, rows, today),
      attentionCount,
    };
  });
}

/** Flagged ones, and those still Scheduled from an earlier day: all need a decision. */
export function listNeedingAttention(
  ctx: ClinicCtx,
  query: AttentionListQuery,
): Promise<AttentionListResponse> {
  const after = positionOf(query.cursor);
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const today = await clinicDateOf(tx, clinicId);
    const limit = query.limit + 1;
    const rows = await repo.selectNeedingAttention(tx, clinicId, { today, after, limit });
    const page = pageOf(rows, query.limit, startOf);
    return {
      ...page,
      items: await withVisits(tx, clinicId, page.items, today),
      clinicDate: today,
      serverTime: new Date().toISOString(),
    };
  });
}

export function listMyAppointments(
  ctx: ClinicCtx,
  query: MyAppointmentsQuery,
): Promise<MyAppointmentsResponse> {
  const after = positionOf(query.cursor);
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const today = await clinicDateOf(tx, clinicId);
    const doctorId = foundOr404(await ownDoctorIdOf(tx, ctx));
    const limit = query.limit + 1;
    const [rows, counts] = await Promise.all([
      repo.selectOfDoctor(tx, clinicId, { doctorId, when: query.when, today, after, limit }),
      repo.countOfDoctor(tx, clinicId, doctorId, today),
    ]);
    const page = pageOf(rows, query.limit, startOf);
    return {
      ...page,
      items: await withVisits(tx, clinicId, page.items, today),
      clinicDate: today,
      ...counts,
    };
  });
}
