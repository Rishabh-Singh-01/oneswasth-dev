import { newId, type Role } from "@oneswasth/shared";
import { describe, expect, it, vi } from "vitest";
import { AppError } from "../../src/lib/errors";
import { AuthApiError } from "../../src/lib/supabase-auth";
import {
  type AccountAuth,
  changePasswordInAuth,
  toMeResponse,
} from "../../src/modules/account/account.service";
import type { AuthSummary } from "../../src/plugins/auth";

const MOBILE = "+919876543210";
const body = { currentPassword: "Temp1234abcd", newPassword: "Fresh5678xyz" };

function fakeAuth(over: Partial<AccountAuth> = {}) {
  const calls: string[] = [];
  const auth: AccountAuth = {
    logout: vi.fn(async (token: string, scope: string) => {
      calls.push(`logout:${token}:${scope}`);
    }),
    updatePassword: vi.fn(async (token: string, pw: string, current: string) => {
      calls.push(`update:${token}:${pw}:${current}`);
    }),
    ...over,
  };
  return { auth, calls };
}
const run = (auth: AccountAuth) => changePasswordInAuth(auth, { accessToken: "user-token", body });
const err = (code: string, status: number) => new AuthApiError(code, status, "x");

describe("changePasswordInAuth", () => {
  it("updates with the user's token and current password (one GoTrue check), then revokes others", async () => {
    const { auth, calls } = fakeAuth();
    await run(auth);
    expect(calls).toEqual([
      "update:user-token:Fresh5678xyz:Temp1234abcd",
      "logout:user-token:others",
    ]);
  });

  it("a wrong current password is 400 current_password_incorrect and nothing is revoked", async () => {
    const { auth } = fakeAuth({
      updatePassword: vi.fn().mockRejectedValue(err("current_password_invalid", 400)),
    });
    await expect(run(auth)).rejects.toMatchObject({
      code: "current_password_incorrect",
      status: 400,
    });
    expect(auth.logout).not.toHaveBeenCalled();
  });
  it.each([
    ["user_banned", 400, "account_deactivated", 403],
    ["over_request_rate_limit", 429, "rate_limited", 429],
  ])("an update failure %s maps to %s", async (code, status, problem, http) => {
    const { auth } = fakeAuth({ updatePassword: vi.fn().mockRejectedValue(err(code, status)) });
    await expect(run(auth)).rejects.toMatchObject({ code: problem, status: http });
  });
  it("an unexpected failure is rethrown unmapped (the error plugin answers)", async () => {
    const boom = new AuthApiError("network_error", 0, "down");
    const { auth } = fakeAuth({ updatePassword: vi.fn().mockRejectedValue(boom) });
    const e = await run(auth).catch((x) => x);
    expect(e).toBe(boom);
    expect(e).not.toBeInstanceOf(AppError);
  });

  it("weak_password from GoTrue is 422 weak_password; the others are not revoked", async () => {
    const { auth } = fakeAuth({
      updatePassword: vi.fn().mockRejectedValue(err("weak_password", 422)),
    });
    await expect(run(auth)).rejects.toMatchObject({ code: "weak_password", status: 422 });
    expect(auth.logout).not.toHaveBeenCalledWith("user-token", "others");
  });
  it("same_password from GoTrue is a 400 validation failure", async () => {
    const { auth } = fakeAuth({
      updatePassword: vi.fn().mockRejectedValue(err("same_password", 422)),
    });
    await expect(run(auth)).rejects.toMatchObject({ code: "validation_failed", status: 400 });
  });

  it("fails closed: if the other sessions cannot be revoked, the request fails", async () => {
    const { auth } = fakeAuth();
    (auth.logout as ReturnType<typeof vi.fn>).mockImplementation(
      async (_t: string, scope: string) => {
        if (scope === "others") {
          throw err("unexpected_failure", 500);
        }
      },
    );
    await expect(run(auth)).rejects.toBeInstanceOf(AuthApiError);
  });

  it("never puts a password in an error it throws", async () => {
    const { auth } = fakeAuth({
      updatePassword: vi.fn().mockRejectedValue(err("current_password_invalid", 400)),
    });
    const e = (await run(auth).then(
      () => null,
      (x: unknown) => x,
    )) as Error;
    expect(JSON.stringify([e.message, e.stack])).not.toMatch(/Temp1234abcd|Fresh5678xyz/);
  });
});

describe("toMeResponse", () => {
  const summary = (over: Partial<AuthSummary["user"]> = {}): AuthSummary => ({
    user: {
      id: newId(),
      fullName: "Asha Verma",
      mobileE164: MOBILE,
      email: null,
      status: "active",
      mustChangePassword: false,
      preferredLanguage: "en",
      tokensValidAfter: null,
      ...over,
    },
    clinic: {
      id: newId(),
      code: "demo",
      name: "Demo",
      timezone: "Asia/Kolkata",
      subscriptionStatus: "active",
      suspendedAt: null,
      access: "active",
    },
    accessToken: "token",
  });

  it("orders roles owner, doctor, receptionist and omits a missing email", () => {
    const roles: Role[] = ["doctor", "owner"];
    const me = toMeResponse(summary(), roles);
    expect(me.roles).toEqual(["owner", "doctor"]);
    expect(me.user).not.toHaveProperty("email");
    expect(me.clinic).toEqual({
      id: expect.any(String),
      code: "demo",
      name: "Demo",
      timezone: "Asia/Kolkata",
      access: "active",
    });
  });
  it("includes the email when present and lets the language be overridden", () => {
    const me = toMeResponse(summary({ email: "a@b.in" }), ["receptionist"], {
      preferredLanguage: "hi",
    });
    expect(me.user).toMatchObject({ email: "a@b.in", preferredLanguage: "hi" });
  });
  it("does not leak internal fields (status, subscription, suspension)", () => {
    const me = toMeResponse(summary(), ["owner"]);
    expect(JSON.stringify(me)).not.toMatch(/subscriptionStatus|suspendedAt|"status"/);
  });
});
