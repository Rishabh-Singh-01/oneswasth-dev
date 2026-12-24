import {
  DEFAULT_TIMEZONE,
  newId,
  type Role,
  type SetupChecklist,
  type SetupItem,
  type SetupStatus,
  type SubscriptionStatus,
  setupChecklist,
  sortRoles,
} from "@oneswasth/shared";
import { withAdminTx } from "../../db/with-admin-tx";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { mapDbError } from "../../lib/db-errors";
import { recordAudit } from "../audit";
import { loadSetupFacts } from "../clinic";
import { PlatformError } from "./platform.errors";
import { ClinicInput, parseInput, parseTimezone, SuspensionReason } from "./platform.input";
import { clinicByCode, type PlatformCtx } from "./platform.lookup";
import * as repo from "./platform.repo";

/**
 * What a subscription change does to setup. Activating needs a complete checklist unless forced;
 * `setup_status` is `active` while subscribed, otherwise the checklist's own state.
 */
function planSubscriptionChange(
  status: SubscriptionStatus,
  checklist: SetupChecklist,
  force: boolean,
): { setupStatus: SetupStatus; forced: boolean; missing: SetupItem[] } {
  if (status === "inactive") {
    const setupStatus = checklist.isComplete ? "pending_activation" : "setup_incomplete";
    return { setupStatus, forced: false, missing: [] };
  }
  const missing = checklist.items.filter((i) => !i.done).map((i) => i.item);
  if (!checklist.isComplete && !force) {
    throw new PlatformError(
      "invalid",
      `Setup is incomplete (missing: ${missing.join(", ")}). Finish it, or use --force to activate anyway.`,
    );
  }
  return { setupStatus: "active", forced: !checklist.isComplete, missing };
}

type LockedClinic = NonNullable<Awaited<ReturnType<typeof repo.lockClinic>>>;

type ByCode = { clinicCode: string };

type NewClinic = {
  id?: string;
  code: string;
  name: string;
  timezone?: string;
  address?: string;
  primaryPhone?: string;
  email?: string;
};

async function createClinic(
  { scope }: PlatformCtx,
  input: NewClinic,
): Promise<{ id: string; created: boolean }> {
  const { name } = parseInput(ClinicInput, input);
  const timezone = parseTimezone(input.timezone ?? DEFAULT_TIMEZONE);
  const id = input.id ?? newId();
  try {
    return await withAdminTx(scope(id), async (tx, ctx) => {
      const inserted = await repo.insertClinic(tx, {
        id,
        code: input.code,
        name,
        timezone,
        address: input.address ?? null,
        primaryPhone: input.primaryPhone ?? null,
        email: input.email ?? null,
      });
      if (!inserted) {
        const existing = await repo.clinicById(tx, id);
        if (existing?.code !== input.code) {
          throw new PlatformError("conflict", `Clinic id ${id} is already used by another clinic`);
        }
        return { id, created: false };
      }
      await repo.insertClinicSettings(tx, id);
      await recordAudit(tx, ctx, {
        action: "clinic.created",
        entityType: "clinic",
        entityId: id,
        after: {
          code: input.code,
          name,
          timezone,
          subscriptionStatus: "inactive",
          setupStatus: "setup_incomplete",
        },
      });
      return { id, created: true };
    });
  } catch (err) {
    throw mapDbError(err, {
      clinics_code_unique: () =>
        new PlatformError("conflict", `Clinic code "${input.code}" is already taken`),
    });
  }
}

async function changeClinic<T>(
  { scope }: PlatformCtx,
  code: string,
  fn: (tx: Tx, ctx: ClinicCtx, clinic: LockedClinic) => Promise<T>,
): Promise<T> {
  const { id } = await clinicByCode(code);
  return withAdminTx(scope(id), async (tx, ctx) => {
    const clinic = await repo.lockClinic(tx, id);
    if (!clinic) {
      throw new PlatformError("not_found", `No clinic with code "${code}"`);
    }
    return fn(tx, ctx, clinic);
  });
}

type SubscriptionChange = ByCode & {
  status: SubscriptionStatus;
  force?: boolean;
};

/**
 * Activating needs a complete setup checklist (the owner has finished setting the clinic up);
 * `force` overrides that and is recorded in the audit row. `setup_status` follows the
 * subscription: `active` while subscribed, otherwise the checklist's own state.
 */
const setSubscription = (platform: PlatformCtx, input: SubscriptionChange) =>
  changeClinic(platform, input.clinicCode, async (tx, ctx, clinic) => {
    if (clinic.subscriptionStatus === input.status) {
      return { changed: false, forced: false, missing: [] as SetupItem[] };
    }
    const checklist = setupChecklist(await loadSetupFacts(tx, clinic.id));
    const { setupStatus, forced, missing } = planSubscriptionChange(
      input.status,
      checklist,
      input.force ?? false,
    );
    await repo.updateClinic(tx, clinic.id, { subscriptionStatus: input.status, setupStatus });
    await recordAudit(tx, ctx, {
      action: "clinic.subscription_changed",
      entityType: "clinic",
      entityId: clinic.id,
      before: { subscriptionStatus: clinic.subscriptionStatus },
      after: { subscriptionStatus: input.status, ...(forced ? { forced: true, missing } : {}) },
    });
    if (setupStatus !== clinic.setupStatus) {
      await recordAudit(tx, ctx, {
        action: "clinic.setup_status_changed",
        entityType: "clinic",
        entityId: clinic.id,
        before: { setupStatus: clinic.setupStatus },
        after: { setupStatus },
      });
    }
    return { changed: true, forced, missing };
  });

const suspend = (platform: PlatformCtx, input: ByCode & { reason: string }) =>
  changeClinic(platform, input.clinicCode, async (tx, ctx, clinic) => {
    const reason = parseInput(SuspensionReason, input.reason);
    if (clinic.suspendedAt) {
      throw new PlatformError("conflict", `Clinic "${input.clinicCode}" is already suspended`);
    }
    const now = new Date();
    await repo.updateClinic(tx, clinic.id, { suspendedAt: now, suspensionReason: reason });
    await recordAudit(tx, ctx, {
      action: "clinic.suspended",
      entityType: "clinic",
      entityId: clinic.id,
      before: { suspendedAt: null, suspensionReason: null },
      after: { suspendedAt: now.toISOString(), suspensionReason: reason },
    });
    return { changed: true };
  });

const reinstate = (platform: PlatformCtx, input: ByCode) =>
  changeClinic(platform, input.clinicCode, async (tx, ctx, clinic) => {
    if (!clinic.suspendedAt) {
      return { changed: false };
    }
    await repo.updateClinic(tx, clinic.id, { suspendedAt: null, suspensionReason: null });
    await recordAudit(tx, ctx, {
      action: "clinic.reinstated",
      entityType: "clinic",
      entityId: clinic.id,
      before: {
        suspendedAt: clinic.suspendedAt.toISOString(),
        suspensionReason: clinic.suspensionReason,
      },
      after: { suspendedAt: null, suspensionReason: null },
    });
    return { changed: true };
  });

async function showClinic({ auth, scope }: PlatformCtx, input: ByCode) {
  const { id } = await clinicByCode(input.clinicCode);
  const { clinic, rows } = await withAdminTx(scope(id), async (tx) => ({
    clinic: await repo.clinicById(tx, id),
    rows: await repo.clinicMembers(tx, id),
  }));
  if (!clinic) {
    throw new PlatformError("not_found", `No clinic with code "${input.clinicCode}"`);
  }
  const byUser = new Map<
    string,
    (typeof rows)[number] & { roles: { role: Role; status: string }[] }
  >();
  for (const r of rows) {
    const m = byUser.get(r.userId) ?? { ...r, roles: [] };
    m.roles.push({ role: r.role, status: r.membershipStatus });
    byUser.set(r.userId, m);
  }
  const members = [...byUser.values()].map((m) => ({
    ...m,
    roles: sortRoles(m.roles, (r) => r.role),
  }));
  // The app has no FK to auth.users (by design); flag drift here instead.
  const missingAuth: string[] = [];
  for (const m of members) {
    if (!(await auth.getUser(m.userId))) {
      missingAuth.push(m.userId);
    }
  }
  return { clinic, members, missingAuth };
}

export const createClinics = (ctx: PlatformCtx) => ({
  createClinic: (input: NewClinic) => createClinic(ctx, input),
  setSubscription: (input: SubscriptionChange) => setSubscription(ctx, input),
  suspend: (input: ByCode & { reason: string }) => suspend(ctx, input),
  reinstate: (input: ByCode) => reinstate(ctx, input),
  showClinic: (input: ByCode) => showClinic(ctx, input),
});
