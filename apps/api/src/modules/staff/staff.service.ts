import {
  canTransitionMembership,
  type DeactivationImpact,
  type DoctorDetail,
  type DoctorListQuery,
  type DoctorListResponse,
  type DoctorSummary,
  type MembershipStatus,
  newId,
  type ReceptionistListQuery,
  type ReceptionistListResponse,
  type ReceptionistSummary,
  type Role,
  setupChecklist,
  sortRoles,
  type UpdateDoctorRequest,
  type UpdateDoctorScheduleRequest,
} from "@oneswasth/shared";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { toTimeOfDay } from "../../lib/clinic-date";
import { decodeCursor, pageOf } from "../../lib/cursor";
import { mapDbError } from "../../lib/db-errors";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { actorOf, assertVersion, definedFields, hasChanges } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { loadSetupFacts, lockClinicForSetup, refreshSetupStatus } from "../clinic";
import * as repo from "./staff.repo";

type DoctorRow = NonNullable<Awaited<ReturnType<typeof repo.selectDoctor>>>;

const toSummary = (d: DoctorRow, roles: Role[]): DoctorSummary => ({
  id: d.id,
  fullName: d.fullName,
  roles: sortRoles(roles),
  status: d.status,
  ...(d.specialization ? { specialization: d.specialization } : {}),
  ...(d.room ? { room: d.room } : {}),
  slotMinutes: d.slotMinutes,
  weeklyBlockCount: d.weeklyBlockCount,
});

const rolesByUser = async (tx: Tx, clinicId: string, userIds: string[]) => {
  const rows = await repo.selectActiveRoles(tx, clinicId, [...new Set(userIds)]);
  const byUser = new Map<string, Role[]>();
  for (const r of rows) {
    byUser.set(r.userId, [...(byUser.get(r.userId) ?? []), r.role]);
  }
  return byUser;
};

async function loadDoctorDetail(tx: Tx, clinicId: string, doctorId: string): Promise<DoctorDetail> {
  const doctor = foundOr404(await repo.selectDoctor(tx, clinicId, doctorId));
  const [roles, blocks] = await Promise.all([
    rolesByUser(tx, clinicId, [doctor.userId]),
    repo.selectActiveBlocks(tx, clinicId, doctorId),
  ]);
  return {
    ...toSummary(doctor, roles.get(doctor.userId) ?? []),
    ...(doctor.registrationNumber ? { registrationNumber: doctor.registrationNumber } : {}),
    blocks: blocks.map((b) => ({
      weekday: b.weekday,
      startsAt: toTimeOfDay(b.startsAt),
      endsAt: toTimeOfDay(b.endsAt),
    })),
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
async function lockedDoctor(tx: Tx, ctx: ClinicCtx, doctorId: string) {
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
        weekly: previous.map((b) => ({
          weekday: b.weekday,
          startsAt: toTimeOfDay(b.startsAt),
          endsAt: toTimeOfDay(b.endsAt),
        })),
      },
      after: { weekly: body.blocks },
    });
    await refreshSetupStatus(tx, ctx);
    return loadDoctorDetail(tx, ctx.clinicId, doctorId);
  });
}

/** What deactivating this doctor would change today (later phases add counts, API-EVO-1). */
export function getDeactivationImpact(
  ctx: ClinicCtx,
  doctorId: string,
): Promise<DeactivationImpact> {
  return withClinicTx(ctx, async (tx) => {
    const target = foundOr404(await repo.selectMembership(tx, ctx.clinicId, doctorId, "doctor"));
    const [facts, activeDoctors, blocks] = await Promise.all([
      loadSetupFacts(tx, ctx.clinicId),
      repo.countActiveDoctors(tx, ctx.clinicId),
      repo.selectActiveBlocks(tx, ctx.clinicId, doctorId),
    ]);
    const counts = target.status === "active" && target.userStatus === "active";
    const after = {
      ...facts,
      scheduledActiveDoctors: facts.scheduledActiveDoctors - (counts && blocks.length > 0 ? 1 : 0),
    };
    return {
      activeDoctorsAfter: activeDoctors - (counts ? 1 : 0),
      setupBecomesIncomplete: setupChecklist(facts).isComplete && !setupChecklist(after).isComplete,
      isSelf: target.userId === ctx.userId,
      weeklyBlocksKept: blocks.length,
    };
  });
}

/**
 * Deactivate or reactivate one membership (the role only, never the user account). The pipeline
 * blocks the user's next request when no active membership is left. Reactivating needs the user
 * account to be active: bringing back an account the admin deactivated is a CLI job.
 */
async function changeMembership(
  tx: Tx,
  ctx: ClinicCtx,
  input: { id: string; role: Role; to: MembershipStatus },
): Promise<void> {
  await lockClinicForSetup(tx, ctx.clinicId);
  const m = foundOr404(await repo.lockMembership(tx, ctx.clinicId, input.id, input.role));
  if (!canTransitionMembership(m.status, input.to)) {
    throw new AppError("invalid_transition", {
      detail: `The ${input.role} is already ${m.status}`,
    });
  }
  if (input.to === "active" && m.userStatus !== "active") {
    throw new AppError("invalid_transition", { detail: "The user account is deactivated" });
  }
  await repo.setMembershipStatus(tx, ctx.clinicId, input.id, input.to);
  await recordAudit(tx, ctx, {
    action: input.to === "active" ? "membership.reactivated" : "membership.deactivated",
    entityType: "membership",
    entityId: input.id,
    before: { status: m.status },
    after: { status: input.to, role: input.role },
  });
  await refreshSetupStatus(tx, ctx);
}

export function setDoctorStatus(
  ctx: ClinicCtx,
  doctorId: string,
  to: MembershipStatus,
): Promise<DoctorDetail> {
  return withClinicTx(ctx, async (tx) => {
    await changeMembership(tx, ctx, { id: doctorId, role: "doctor", to });
    return loadDoctorDetail(tx, ctx.clinicId, doctorId);
  });
}

export function listReceptionists(
  ctx: ClinicCtx,
  query: ReceptionistListQuery,
): Promise<ReceptionistListResponse> {
  return withClinicTx(ctx, async (tx) => {
    const before = query.cursor ? decodeCursor(query.cursor).id : undefined;
    const rows = await repo.selectReceptionists(tx, ctx.clinicId, before, query.limit + 1);
    return pageOf(rows, query.limit, (r) => r.id);
  });
}

export async function setReceptionistStatus(
  ctx: ClinicCtx,
  receptionistId: string,
  to: MembershipStatus,
): Promise<ReceptionistSummary> {
  try {
    return await withClinicTx(ctx, async (tx) => {
      await changeMembership(tx, ctx, { id: receptionistId, role: "receptionist", to });
      const row = foundOr404(await repo.selectReceptionist(tx, ctx.clinicId, receptionistId));
      return row;
    });
  } catch (err) {
    throw mapDbError(err, {
      clinic_memberships_one_receptionist: () =>
        new AppError("receptionist_already_active", {
          detail: "Deactivate the active receptionist first",
        }),
    });
  }
}
