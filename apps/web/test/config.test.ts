import { describe, expect, it } from "vitest";
import { devRoutesEnabled } from "../src/config";

describe("devRoutesEnabled", () => {
  it("is always on in `vite dev`", () => {
    expect(devRoutesEnabled(true, undefined)).toBe(true);
    expect(devRoutesEnabled(true, "0")).toBe(true);
  });
  it.each(["1", "true"])("is on in a build when the flag is %s", (flag) => {
    expect(devRoutesEnabled(false, flag)).toBe(true);
  });
  it.each([undefined, "", "0", "false", "no", "TRUE "])(
    "is off in a build when the flag is %j (so 0 and false really disable it)",
    (flag) => {
      expect(devRoutesEnabled(false, flag)).toBe(false);
    },
  );
});
