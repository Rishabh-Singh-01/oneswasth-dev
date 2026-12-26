import {
  type DoctorDetail,
  type DoctorListQuery,
  type DoctorListResponse,
  newId,
  type Role,
  type UpdateDoctorRequest,
  type UpdateDoctorScheduleRequest,
} from "@oneswasth/shared";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { decodeCursor, pageOf } from "../../lib/cursor";
import { foundOr404 } from "../../lib/rows";
import { actorOf, assertVersion, definedFields, hasChanges } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { countComing, refreshFlags } from "../calendar";
import { clinicDateOf, lockClinicForSetup, refreshSetupStatus } from "../clinic";
import { toBlock, toSummary } from "./staff.mapper";
import * as repo from "./staff.repo";

const rolesByUser = async (tx: Tx, clinicId: string, userIds: string[]) => {
  const rows = await repo.selectActiveRoles(tx, clinicId, [...new Set(userIds)]);
  const byUser = new Map<string, Role[]>();
  for (const r of rows) {
    byUser.set(r.userId, [...(byUser.get(r.userId) ?? []), r.role]);
  }
  return byUser;
};

export async function loadDoctorDetail(
  tx: Tx,
  clinicId: string,
  doctorId: string,
): Promise<DoctorDetail> {
  const doctor = foundOr404(await repo.selectDoctor(tx, clinicId, doctorId));
  const [roles, blocks, appointmentsNext7Days] = await Promise.all([
    rolesByUser(tx, clinicId, [doctor.userId]),
    repo.selectActiveBlocks(tx, clinicId, doctorId),
    countComing(tx, clinicId, doctorId, 7),
  ]);
  return {
    ...toSummary(doctor, roles.get(doctor.userId) ?? []),
    ...(doctor.registrationNumber ? { registrationNumber: doctor.registrationNumber } : {}),
    blocks: blocks.map(toBlock),
    appointmentsNext7Days,
    version: doctor.version,
  };
}

export function listDoctors(ctx: ClinicCtx, query: DoctorListQuery): Promise<DoctorListResponse> {
  return withClinicTx(ctx, async (tx) => {
    const after = query.cursor ? decodeCursor(query.cursor).id : undefined;
    const rows = await repo.selectDoctors(tx, ctx.clinicId, after, query.limit + 1);
    const page = pageOf(rows, query.limit, (r) => r.id);
    const roles = await rolesByUser(
      tx,
      ctx.clinicId,
      page.items.map((r) => r.userId),
    );
    return { ...page, items: page.items.map((d) => toSummary(d, roles.get(d.userId) ?? [])) };
  });
}

export function getDoctor(ctx: ClinicCtx, doctorId: string): Promise<DoctorDetail> {
  return withClinicTx(ctx, (tx) => loadDoctorDetail(tx, ctx.clinicId, doctorId));
}

/** Clinic lock, then the doctor's row; 404 for an id that is not a doctor of this clinic. */
export async function lockedDoctor(tx: Tx, ctx: ClinicCtx, doctorId: string) {
  await lockClinicForSetup(tx, ctx.clinicId);
  const doctor = foundOr404(await repo.lockDoctor(tx, ctx.clinicId, doctorId));
  return doctor;
}

export function updateDoctor(
  ctx: ClinicCtx,
  doctorId: string,
  body: UpdateDoctorRequest,
): Promise<DoctorDetail> {
  return withClinicTx(ctx, async (tx) => {
    const doctor = await lockedDoctor(tx, ctx, doctorId);
    assertVersion(doctor.version, body.expectedVersion);
    const { expectedVersion: _v, ...patch } = body;
    const before = {
      specialization: doctor.specialization,
      registrationNumber: doctor.registrationNumber,
      room: doctor.room,
      slotMinutes: doctor.slotMinutes,
    };
    const after = { ...before, ...definedFields(patch) };
    if (hasChanges(before, after)) {
      await repo.updateDoctorProfile(tx, ctx.clinicId, doctorId, actorOf(ctx), after);
      await recordAudit(tx, ctx, {
        action: "doctor.profile_updated",
        entityType: "doctor",
        entityId: doctorId,
        before,
        after,
      });
    }
    return loadDoctorDetail(tx, ctx.clinicId, doctorId);
  });
}

/** Replaces the doctor's whole week; old rows are retired, not deleted. Lock order: clinic, doctor. */
export function updateDoctorSchedule(
  ctx: ClinicCtx,
  doctorId: string,
  body: UpdateDoctorScheduleRequest,
): Promise<DoctorDetail> {
  return withClinicTx(ctx, async (tx) => {
    const doctor = await lockedDoctor(tx, ctx, doctorId);
    assertVersion(doctor.version, body.expectedVersion);
    const actor = actorOf(ctx);
    const previous = await repo.selectActiveBlocks(tx, ctx.clinicId, doctorId);
    await repo.retireActiveBlocks(tx, ctx.clinicId, doctorId);
    await repo.insertBlocks(
      tx,
      body.blocks.map((b) => ({
        id: newId(),
        clinicId: ctx.clinicId,
        doctorId,
        weekday: b.weekday,
        startsAt: b.startsAt,
        endsAt: b.endsAt,
        createdBy: actor,
      })),
    );
    await repo.updateDoctorProfile(tx, ctx.clinicId, doctorId, actor, {});
    await recordAudit(tx, ctx, {
      action: "doctor.schedule_updated",
      entityType: "doctor",
      entityId: doctorId,
      before: {
        weekly: previous.map(toBlock),
      },
      after: { weekly: body.blocks },
    });
    await refreshSetupStatus(tx, ctx);
    await refreshFlags(tx, ctx, { today: await clinicDateOf(tx, ctx.clinicId), doctorId });
    return loadDoctorDetail(tx, ctx.clinicId, doctorId);
  });
}
