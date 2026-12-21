import { describe, expect, it } from "vitest";
import {
  ALLOWED_ROLE_SETS,
  ChangePasswordRequest,
  clinicAccessOf,
  formatIndianMobile,
  hasAnyRole,
  isAllowedRoleSet,
  Language,
  LOGIN_EMAIL_DOMAIN,
  loginEmailFor,
  MeResponse,
  MobileE164,
  NewPassword,
  normalizeIndianMobile,
  type Role,
  sortRoles,
  UpdateMeRequest,
} from "../src";

describe("normalizeIndianMobile", () => {
  it.each([
    "9876543210",
    "98765 43210",
    "098765-43210",
    "+91 98765 43210",
    "+919876543210",
    "919876543210",
    "(+91) 98765-43210",
    "  9876543210  ",
  ])("accepts %j", (input) => {
    expect(normalizeIndianMobile(input)).toBe("+919876543210");
  });

  it.each([
    "",
    "12345",
    "5876543210", // must start 6-9
    "98765432101", // too long
    "+1 9876543210", // wrong country
    "+449876543210",
    "0091 9876543210", // international prefix not supported
    "98765x43210",
    "abcdefghij",
    "+91 5876543210",
    "9876543210@x.com",
  ])("rejects %j", (input) => {
    expect(normalizeIndianMobile(input)).toBeNull();
  });

  it("produces values accepted by MobileE164", () => {
    expect(MobileE164.safeParse(normalizeIndianMobile("98765 43210")).success).toBe(true);
    expect(MobileE164.safeParse("9876543210").success).toBe(false);
  });
});

describe("loginEmailFor", () => {
  it("derives the internal email from the E.164 number", () => {
    expect(loginEmailFor("+919876543210" as MobileE164)).toBe(`919876543210@${LOGIN_EMAIL_DOMAIN}`);
  });
});

describe("NewPassword", () => {
  it.each(["abcdefg1", "Passw0rdOK", "a1".repeat(36)])("accepts %j", (p) => {
    expect(NewPassword.safeParse(p).success).toBe(true);
  });
  it.each([
    ["too short", "abc1234"],
    ["no digit", "abcdefghij"],
    ["no letter", "1234567890"],
    ["over 72 chars", `a1${"x".repeat(71)}`],
    ["over 72 bytes", `a1${"अ".repeat(30)}`], // 32 chars but 92 bytes
  ])("rejects %s", (_, p) => {
    expect(NewPassword.safeParse(p).success).toBe(false);
  });
});

describe("ChangePasswordRequest", () => {
  it("accepts a different valid new password", () => {
    expect(
      ChangePasswordRequest.safeParse({
        currentPassword: "Temp1234abcd",
        newPassword: "Fresh5678xy",
      }).success,
    ).toBe(true);
  });
  it("rejects a new password equal to the current one, on newPassword", () => {
    const r = ChangePasswordRequest.safeParse({
      currentPassword: "Same1234abcd",
      newPassword: "Same1234abcd",
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(["newPassword"]);
  });
  it("rejects unknown fields instead of ignoring them", () => {
    const r = ChangePasswordRequest.safeParse({
      currentPassword: "Temp1234abcd",
      newPassword: "Fresh5678xy",
      mustChangePassword: false,
    });
    expect(r.success).toBe(false);
  });
  it("rejects a weak new password and a missing current password", () => {
    expect(
      ChangePasswordRequest.safeParse({ currentPassword: "x", newPassword: "weak" }).success,
    ).toBe(false);
    expect(
      ChangePasswordRequest.safeParse({ currentPassword: "", newPassword: "Fresh5678xy" }).success,
    ).toBe(false);
  });
});

describe("roles", () => {
  it("hasAnyRole matches any held role", () => {
    expect(hasAnyRole(["doctor"], ["owner", "doctor"])).toBe(true);
    expect(hasAnyRole(["owner", "doctor"], ["receptionist"])).toBe(false);
    expect(hasAnyRole([], ["owner"])).toBe(false);
  });
  it("isAllowedRoleSet follows the MVP allowlist, ignoring order and duplicates", () => {
    expect(isAllowedRoleSet(["owner"])).toBe(true);
    expect(isAllowedRoleSet(["doctor", "owner"])).toBe(true);
    expect(isAllowedRoleSet(["owner", "doctor", "owner"])).toBe(true);
    expect(isAllowedRoleSet(["receptionist", "doctor"])).toBe(false);
    expect(isAllowedRoleSet(["owner", "receptionist"])).toBe(false);
    expect(isAllowedRoleSet(["owner", "receptionist", "doctor"])).toBe(false);
    expect(isAllowedRoleSet([])).toBe(false);
  });
  it("the allowlist is exactly the three single roles plus owner+doctor", () => {
    expect(ALLOWED_ROLE_SETS).toHaveLength(4);
  });
});

describe("me contracts", () => {
  it("Language is the single enum for en/hi", () => {
    expect(Language.options).toEqual(["en", "hi"]);
  });
  it("UpdateMeRequest takes language, name and email, and nothing else", () => {
    expect(UpdateMeRequest.safeParse({ preferredLanguage: "hi" }).success).toBe(true);
    expect(UpdateMeRequest.safeParse({ preferredLanguage: "fr" }).success).toBe(false);
    expect(UpdateMeRequest.parse({ fullName: "  Asha Rao ", email: " asha@example.com " })).toEqual(
      {
        fullName: "Asha Rao",
        email: "asha@example.com",
      },
    );
    expect(UpdateMeRequest.safeParse({}).success).toBe(false);
    expect(UpdateMeRequest.safeParse({ fullName: "   " }).success).toBe(false);
    expect(UpdateMeRequest.safeParse({ email: "nope" }).success).toBe(false);
    expect(UpdateMeRequest.safeParse({ preferredLanguage: "hi", clinicId: "x" }).success).toBe(
      false,
    );
  });
  it("MeResponse parses the documented shape", () => {
    const id = "0190f3a0-0000-7000-8000-000000000001";
    const r = MeResponse.safeParse({
      user: {
        id,
        fullName: "Asha Verma",
        mobileE164: "+919876543210",
        preferredLanguage: "en",
        mustChangePassword: false,
      },
      roles: ["owner", "doctor"],
      clinic: { id, code: "demo", name: "Demo Clinic", timezone: "Asia/Kolkata", access: "active" },
    });
    expect(r.success).toBe(true);
  });
});

describe("clinicAccessOf", () => {
  it("suspension wins over the subscription", () => {
    expect(clinicAccessOf({ subscriptionStatus: "active", suspendedAt: new Date() })).toBe(
      "suspended",
    );
    expect(clinicAccessOf({ subscriptionStatus: "inactive", suspendedAt: new Date() })).toBe(
      "suspended",
    );
  });
  it("otherwise follows the subscription", () => {
    expect(clinicAccessOf({ subscriptionStatus: "active", suspendedAt: null })).toBe("active");
    expect(clinicAccessOf({ subscriptionStatus: "inactive", suspendedAt: null })).toBe("inactive");
  });
});

describe("sortRoles", () => {
  it("orders owner, doctor, receptionist without mutating the input", () => {
    const input: Role[] = ["receptionist", "doctor", "owner"];
    expect(sortRoles(input)).toEqual(["owner", "doctor", "receptionist"]);
    expect(input).toEqual(["receptionist", "doctor", "owner"]);
  });
  it("sorts objects by a role key", () => {
    const rows = [{ role: "doctor" as const }, { role: "owner" as const }];
    expect(sortRoles(rows, (r) => r.role).map((r) => r.role)).toEqual(["owner", "doctor"]);
  });
});

describe("formatIndianMobile", () => {
  it("groups as +91 XXXXX XXXXX", () => {
    expect(formatIndianMobile(MobileE164.parse("+919876543210"))).toBe("+91 98765 43210");
  });
});
