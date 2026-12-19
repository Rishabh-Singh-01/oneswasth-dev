import { newId } from "@oneswasth/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, initDb } from "../../src/db/client";
import { clinics } from "../../src/db/schema";
import { withAdminTx } from "../../src/db/with-admin-tx";
import { type ClinicCtx, withClinicTx } from "../../src/db/with-clinic-tx";
import { recordAudit } from "../../src/modules/audit";
import { URLS } from "./env";
import { rawSeed } from "./helpers/raw-seed";

const seed = rawSeed();
let clinicId: string;
let userId: string;
let ctx: ClinicCtx;

beforeAll(async () => {
  initDb(URLS.api, { max: 5 });
  clinicId = await seed.clinic();
  userId = await seed.user();
  await seed.member(clinicId, userId, "owner");
  await seed.member(clinicId, userId, "doctor");
  ctx = {
    clinicId,
    userId,
    roles: ["owner", "doctor"],
    actorKind: "user",
    requestId: "req-audit-1",
  };
});
afterAll(async () => {
  await closeDb();
  await seed.cleanup();
});

const rows = (action: string) =>
  seed.admin`select * from app.audit_events where clinic_id = ${clinicId} and action = ${action}`;

describe("recordAudit", () => {
  it("commits with the business write and stores actor, roles and request id", async () => {
    await withClinicTx(ctx, async (tx) => {
      await tx
        .update(clinics)
        .set({ name: "Renamed", timezone: "Asia/Kolkata" })
        .where(eq(clinics.id, clinicId));
      await recordAudit(tx, ctx, {
        action: "user.updated",
        entityType: "clinic",
        entityId: clinicId,
        before: { name: "Clinic 1", timezone: "Asia/Kolkata" },
        after: { name: "Renamed", timezone: "Asia/Kolkata" },
      });
    });
    const [clinic] = await seed.admin`select name from app.clinics where id = ${clinicId}`;
    expect(clinic?.name).toBe("Renamed");
    const [ev] = await rows("user.updated");
    expect(ev).toMatchObject({
      clinic_id: clinicId,
      actor_user_id: userId,
      actor_kind: "user",
      actor_roles: ["owner", "doctor"],
      entity_type: "clinic",
      entity_id: clinicId,
      request_id: "req-audit-1",
      before: { name: "Clinic 1" },
      after: { name: "Renamed" },
    });
    expect(ev?.before).not.toHaveProperty("timezone"); // unchanged key dropped
  });

  it("rolls back with the business write when the transaction throws afterwards", async () => {
    const attempt = withClinicTx(ctx, async (tx) => {
      await tx.update(clinics).set({ name: "Never saved" }).where(eq(clinics.id, clinicId));
      await recordAudit(tx, ctx, {
        action: "clinic.suspended",
        entityType: "clinic",
        entityId: clinicId,
      });
      throw new Error("boom");
    });
    await expect(attempt).rejects.toThrow("boom");
    expect(await rows("clinic.suspended")).toHaveLength(0);
    const [clinic] = await seed.admin`select name from app.clinics where id = ${clinicId}`;
    expect(clinic?.name).toBe("Renamed");
  });

  it("rolls back the business write when the audit insert itself fails", async () => {
    const attempt = withClinicTx(ctx, async (tx) => {
      await tx.update(clinics).set({ name: "Also never saved" }).where(eq(clinics.id, clinicId));
      // a clinic context for a different clinic is rejected by RLS (WITH CHECK on audit_events)
      await recordAudit(
        tx,
        { ...ctx, clinicId: newId() },
        { action: "clinic.created", entityType: "clinic", entityId: clinicId },
      );
    });
    await expect(attempt).rejects.toThrow();
    const [clinic] = await seed.admin`select name from app.clinics where id = ${clinicId}`;
    expect(clinic?.name).toBe("Renamed");
  });

  it("never stores secrets passed by mistake", async () => {
    await withClinicTx(ctx, (tx) =>
      recordAudit(tx, ctx, {
        action: "user.password_reset",
        entityType: "user",
        entityId: userId,
        after: { mustChangePassword: true, password: "Temp1234abcd" },
      }),
    );
    const [ev] = await rows("user.password_reset");
    expect(JSON.stringify(ev)).not.toContain("Temp1234abcd");
    expect(ev?.after).toEqual({ mustChangePassword: true, password: "[redacted]" });
  });
});

describe("withAdminTx", () => {
  it("audits as platform_admin with no roles and the given request id", async () => {
    await withAdminTx({ clinicId, requestId: "cli-123" }, async (tx) => {
      await recordAudit(
        tx,
        { clinicId, userId: null, roles: [], actorKind: "platform_admin", requestId: "cli-123" },
        { action: "clinic.reinstated", entityType: "clinic", entityId: clinicId },
      );
    });
    const [ev] = await rows("clinic.reinstated");
    expect(ev).toMatchObject({
      actor_kind: "platform_admin",
      actor_user_id: null,
      actor_roles: [],
      request_id: "cli-123",
    });
  });
});
