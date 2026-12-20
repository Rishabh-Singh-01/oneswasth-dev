import { describe, expect, it } from "vitest";
import { navFor } from "../../src/app/shell/nav";
import { roleLabel } from "../../src/features/auth/roles";

const paths = (roles: Parameters<typeof navFor>[0]) => navFor(roles).items.map((i) => i.path);

describe("navFor", () => {
  it("receptionist: front desk only, home is the dashboard", () => {
    const nav = navFor(["receptionist"]);
    expect(nav.sections.map((s) => s.key)).toEqual(["reception"]);
    expect(paths(["receptionist"])).toEqual([
      "/dashboard",
      "/queue",
      "/patients",
      "/appointments",
      "/follow-ups",
      "/clinic-settings",
    ]);
    expect(nav.home).toBe("/dashboard");
  });

  it("doctor: own practice only", () => {
    expect(paths(["doctor"])).toEqual([
      "/dashboard",
      "/my-queue",
      "/my-appointments",
      "/patient-search",
      "/my-follow-ups",
      "/my-availability",
      "/clinic-settings",
      "/profile",
    ]);
    expect(navFor(["doctor"]).home).toBe("/dashboard");
  });

  it("owner only: clinic setup, home is the setup summary, no clinical pages", () => {
    const nav = navFor(["owner"]);
    expect(nav.sections.map((s) => s.key)).toEqual(["clinicSetup"]);
    expect(nav.home).toBe("/setup");
    expect(paths(["owner"])).toEqual([
      "/setup",
      "/setup/profile",
      "/setup/hours",
      "/setup/contact",
      "/setup/doctors",
      "/setup/receptionists",
    ]);
  });

  it("owner + doctor: doctor section then clinic setup, dashboard once", () => {
    const nav = navFor(["owner", "doctor"]);
    expect(nav.sections.map((s) => s.key)).toEqual(["doctor", "clinicSetup"]);
    expect(nav.home).toBe("/dashboard");
    expect(nav.items.filter((i) => i.path === "/dashboard")).toHaveLength(1);
  });

  it("owner + doctor: the doctor's view-only Clinic Settings is hidden (the owner edits it under Setup)", () => {
    expect(paths(["owner", "doctor"])).not.toContain("/clinic-settings");
  });

  it("setupOnly (inactive clinic): only the owner section, home is the setup summary", () => {
    for (const roles of [["owner"], ["owner", "doctor"]] as const) {
      const nav = navFor(roles, { setupOnly: true });
      expect(nav.sections.map((s) => s.key)).toEqual(["clinicSetup"]);
      expect(nav.home).toBe("/setup");
      expect(nav.items.map((i) => i.path)).toEqual(paths(["owner"]));
    }
  });

  it("never lists a path twice", () => {
    const all = paths(["owner", "doctor", "receptionist"]);
    expect(new Set(all).size).toBe(all.length);
  });

  it("labels the role set", () => {
    expect(roleLabel(["owner", "doctor"])).toBe("ownerDoctor");
    expect(roleLabel(["owner"])).toBe("owner");
    expect(roleLabel(["doctor"])).toBe("doctor");
    expect(roleLabel(["receptionist"])).toBe("receptionist");
  });
});
