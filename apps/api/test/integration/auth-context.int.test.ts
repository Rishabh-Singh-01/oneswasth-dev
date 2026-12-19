import { newId } from "@oneswasth/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadAuthContext } from "../../src/db/auth-context";
import { closeDb, initDb } from "../../src/db/client";
import { URLS } from "./env";
import { rawSeed } from "./helpers/raw-seed";

const seed = rawSeed();
beforeAll(() => initDb(URLS.api, { max: 3 }));
afterAll(async () => {
  await closeDb();
  await seed.cleanup();
});

describe("loadAuthContext", () => {
  it("returns the user, clinic and every active role", async () => {
    const clinic = await seed.clinic({ subscription: "active" });
    const user = await seed.user({ mustChange: true });
    await seed.member(clinic, user, "owner");
    await seed.member(clinic, user, "doctor");
    const ctx = await loadAuthContext(user);
    expect(ctx?.user).toMatchObject({
      id: user,
      status: "active",
      mustChangePassword: true,
      preferredLanguage: "en",
    });
    expect(ctx?.clinic).toMatchObject({
      id: clinic,
      subscriptionStatus: "active",
      suspendedAt: null,
      timezone: "Asia/Kolkata",
    });
    expect([...(ctx?.roles ?? [])].sort()).toEqual(["doctor", "owner"]);
  });

  it("reports suspension", async () => {
    const clinic = await seed.clinic({ subscription: "active", suspended: true });
    const user = await seed.user();
    await seed.member(clinic, user, "receptionist");
    const ctx = await loadAuthContext(user);
    expect(ctx?.clinic?.suspendedAt).toBeInstanceOf(Date);
  });

  it("returns null for an unknown user", async () => {
    expect(await loadAuthContext(newId())).toBeNull();
  });

  it("returns the user with no clinic and no roles when there is no active membership", async () => {
    const clinic = await seed.clinic();
    const none = await seed.user();
    const gone = await seed.user();
    await seed.member(clinic, gone, "doctor", "deactivated");
    for (const id of [none, gone]) {
      const ctx = await loadAuthContext(id);
      expect(ctx?.user.id).toBe(id);
      expect(ctx?.clinic).toBeNull();
      expect(ctx?.roles).toEqual([]);
    }
  });

  it("returns a deactivated user's status so the pipeline can block them", async () => {
    const clinic = await seed.clinic({ subscription: "active" });
    const user = await seed.user({ status: "deactivated" });
    await seed.member(clinic, user, "doctor", "deactivated");
    expect((await loadAuthContext(user))?.user.status).toBe("deactivated");
  });

  it("ignores another clinic's roles and users entirely", async () => {
    const a = await seed.clinic({ subscription: "active" });
    const b = await seed.clinic({ subscription: "active" });
    const ua = await seed.user();
    const ub = await seed.user();
    await seed.member(a, ua, "receptionist");
    await seed.member(b, ub, "owner");
    const ctx = await loadAuthContext(ua);
    expect(ctx?.clinic?.id).toBe(a);
    expect(ctx?.roles).toEqual(["receptionist"]);
  });

  it("throws when active memberships span more than one clinic", async () => {
    const a = await seed.clinic();
    const b = await seed.clinic();
    const user = await seed.user();
    await seed.member(a, user, "doctor");
    await seed.member(b, user, "doctor");
    await expect(loadAuthContext(user)).rejects.toThrow(/2 clinics/);
  });
});
