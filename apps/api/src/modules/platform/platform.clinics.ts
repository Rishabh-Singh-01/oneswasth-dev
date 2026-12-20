import { newId, type Role, type SubscriptionStatus, sortRoles } from "@oneswasth/shared";
import { withAdminTx } from "../../db/with-admin-tx";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { recordAudit } from "../audit";
import { PlatformError, rethrowUnique } from "./platform.errors";
import { ClinicInput, parseInput, parseTimezone, SuspensionReason } from "./platform.input";
import { clinicByCode, type PlatformCtx } from "./platform.lookup";
import * as repo from "./platform.repo";

type LockedClinic = NonNullable<Awaited<ReturnType<typeof repo.lockClinic>>>;

export function createClinics({ auth, scope }: PlatformCtx) {
  async function createClinic(input: {
    id?: string;
    code: string;
    name: string;
    timezone?: string;
    address?: string;
    primaryPhone?: string;
    email?: string;
  }): Promise<{ id: string; created: boolean }> {
    const { name } = parseInput(ClinicInput, input);
    const timezone = parseTimezone(input.timezone ?? "Asia/Kolkata");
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
            throw new PlatformError(
              "conflict",
              `Clinic id ${id} is already used by another clinic`,
            );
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
      return rethrowUnique(err, {
        clinics_code_unique: () =>
          new PlatformError("conflict", `Clinic code "${input.code}" is already taken`),
      });
    }
  }

  async function changeClinic<T>(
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

  const setSubscription = (input: { clinicCode: string; status: SubscriptionStatus }) =>
    changeClinic(input.clinicCode, async (tx, ctx, clinic) => {
      if (clinic.subscriptionStatus === input.status) {
        return { changed: false };
      }
      await repo.updateClinic(tx, clinic.id, { subscriptionStatus: input.status });
      await recordAudit(tx, ctx, {
        action: "clinic.subscription_changed",
        entityType: "clinic",
        entityId: clinic.id,
        before: { subscriptionStatus: clinic.subscriptionStatus },
        after: { subscriptionStatus: input.status },
      });
      return { changed: true };
    });

  const suspend = (input: { clinicCode: string; reason: string }) =>
    changeClinic(input.clinicCode, async (tx, ctx, clinic) => {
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

  const reinstate = (input: { clinicCode: string }) =>
    changeClinic(input.clinicCode, async (tx, ctx, clinic) => {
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

  async function showClinic(input: { clinicCode: string }) {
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

  return { createClinic, setSubscription, suspend, reinstate, showClinic };
}
