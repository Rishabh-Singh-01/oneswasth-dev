import { NewPassword } from "@oneswasth/shared";
import { describe, expect, it } from "vitest";
import { generateTempPassword } from "../../src/lib/temp-password";

describe("generateTempPassword", () => {
  const samples = Array.from({ length: 2000 }, generateTempPassword);

  it("is 12 characters from the unambiguous alphabet (no 0 O o 1 l I)", () => {
    for (const p of samples) {
      expect(p).toMatch(/^[A-HJ-NP-Za-km-z2-9]{12}$/);
    }
  });
  it("always has a letter and a digit, so it satisfies the shared password policy", () => {
    for (const p of samples) {
      expect(p).toMatch(/[A-Za-z]/);
      expect(p).toMatch(/\d/);
      expect(NewPassword.safeParse(p).success).toBe(true);
    }
  });
  it("does not repeat", () => {
    expect(new Set(samples).size).toBe(samples.length);
  });
  it("spreads the digit and letter across positions (not always first)", () => {
    const digitAt = new Set(samples.map((p) => p.search(/\d/)));
    expect(digitAt.size).toBeGreaterThan(4);
  });
});
