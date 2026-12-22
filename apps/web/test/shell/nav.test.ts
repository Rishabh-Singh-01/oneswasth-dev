import { describe, expect, it } from "vitest";
import { navFor, railFor } from "../../src/app/shell/nav";
import { roleLabel } from "../../src/features/auth/roles";

const paths = (roles: Parameters<typeof navFor>[0]) => navFor(roles).items.map((i) => i.path);

describe("navFor", () => {
  it("receptionist: front desk only, home is the dashboard", () => {
    expect(paths(["receptionist"])).toEqual([
      "/dashboard",
      "/queue",
      "/patients",
      "/appointments",
      "/follow-ups",
      "/clinic-settings",
    ]);
    expect(navFor(["receptionist"]).home).toBe("/dashboard");
  });

  it("doctor: own practice and the view-only clinic settings", () => {
    expect(paths(["doctor"])).toEqual([
      "/dashboard",
      "/my-queue",
      "/my-appointments",
      "/patient-search",
      "/my-follow-ups",
      "/my-availability",
      "/profile",
      "/clinic-settings",
    ]);
    expect(navFor(["doctor"]).home).toBe("/dashboard");
  });

  const SETUP_PATHS = [
    "/setup",
    "/setup/profile",
    "/setup/hours",
    "/setup/contact",
    "/setup/doctors",
    "/setup/receptionists",
  ];

  it("owner only: clinic setup, home is the setup summary, no clinical pages", () => {
    expect(paths(["owner"])).toEqual(SETUP_PATHS);
    expect(navFor(["owner"]).home).toBe("/setup");
  });

  it("owner + doctor: both, without the view-only Clinic settings", () => {
    expect(paths(["owner", "doctor"])).toEqual(expect.arrayContaining(["/my-queue", "/setup"]));
    expect(paths(["owner", "doctor"])).not.toContain("/clinic-settings");
    expect(navFor(["owner", "doctor"]).home).toBe("/dashboard");
  });

  it("setupOnly (inactive clinic): only the owner pages, home is the setup summary", () => {
    for (const roles of [["owner"], ["owner", "doctor"]] as const) {
      const nav = navFor(roles, { setupOnly: true });
      expect(nav.home).toBe("/setup");
      expect(nav.items.map((i) => i.path)).toEqual(SETUP_PATHS);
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

describe("railFor", () => {
  const keys = (...args: Parameters<typeof railFor>) => railFor(...args).sections.map((s) => s.key);
  const links = (...args: Parameters<typeof railFor>) =>
    railFor(...args).sections.flatMap((s) => s.items.map((i) => i.label));

  it("receptionist: the front desk rail", () => {
    expect(railFor(["receptionist"], "/queue").workspace).toBe("reception");
    expect(keys(["receptionist"], "/queue")).toEqual(["reception", "clinic"]);
  });

  it("doctor: the doctor rail with the clinic settings link and no switch", () => {
    expect(railFor(["doctor"], "/profile").workspace).toBe("doctor");
    expect(keys(["doctor"], "/profile")).toEqual(["today", "patients", "me", "clinic"]);
  });

  it("owner: the owner rail everywhere, with no switch", () => {
    for (const path of ["/setup", "/profile"]) {
      expect(railFor(["owner"], path).workspace).toBe("owner");
      expect(keys(["owner"], path)).toEqual(["setup", "staff"]);
    }
  });

  it("owner + doctor: the URL picks the workspace, and each rail switches to the other", () => {
    const roles = ["owner", "doctor"] as const;
    for (const path of ["/setup", "/setup/doctors/abc"]) {
      expect(railFor(roles, path).workspace).toBe("owner");
      expect(links(roles, path)).toContain("doctorWorkspace");
    }
    for (const path of ["/dashboard", "/profile", "/setupx"]) {
      expect(railFor(roles, path).workspace).toBe("doctor");
      expect(keys(roles, path)).toEqual(["today", "patients", "me", "switch"]);
      expect(links(roles, path)).toContain("clinicSettings");
    }
  });

  it("setup mode: always the owner rail, and nothing to switch to", () => {
    const rail = railFor(["owner", "doctor"], "/profile", { setupOnly: true });
    expect(rail.workspace).toBe("owner");
    expect(rail.sections.map((s) => s.key)).toEqual(["setup", "staff"]);
  });
});
