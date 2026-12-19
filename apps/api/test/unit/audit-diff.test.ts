import { describe, expect, it } from "vitest";
import { diffChanged } from "../../src/modules/audit/audit.diff";

describe("diffChanged", () => {
  it("drops unchanged keys on both sides", () => {
    expect(
      diffChanged(
        { name: "A", timezone: "Asia/Kolkata", version: 1 },
        { name: "B", timezone: "Asia/Kolkata", version: 2 },
      ),
    ).toEqual({ before: { name: "A", version: 1 }, after: { name: "B", version: 2 } });
  });
  it("keeps a key that was added or removed", () => {
    expect(diffChanged({ a: 1 }, { a: 1, b: 2 })).toEqual({ before: {}, after: { b: 2 } });
    expect(diffChanged({ a: 1, b: 2 }, { a: 1 })).toEqual({ before: { b: 2 }, after: {} });
  });
  it("compares nested values by content", () => {
    expect(diffChanged({ x: { y: [1, 2] } }, { x: { y: [1, 2] } })).toEqual({
      before: {},
      after: {},
    });
    expect(diffChanged({ x: { y: [1, 2] } }, { x: { y: [1, 3] } }).after).toEqual({
      x: { y: [1, 3] },
    });
  });
  it("keeps a create (no before) or a removal (no after) whole", () => {
    expect(diffChanged(undefined, { a: 1 })).toEqual({ before: null, after: { a: 1 } });
    expect(diffChanged({ a: 1 }, null)).toEqual({ before: { a: 1 }, after: null });
    expect(diffChanged(undefined, undefined)).toEqual({ before: null, after: null });
  });
  it("redacts secret-like keys, even in a create", () => {
    const r = diffChanged(undefined, {
      fullName: "A",
      password: "hunter2",
      accessToken: "t",
      noteBody: "x",
    });
    expect(r.after).toEqual({
      fullName: "A",
      password: "[redacted]",
      accessToken: "[redacted]",
      noteBody: "[redacted]",
    });
    expect(
      JSON.stringify(diffChanged({ pw: 1, password: "a" }, { pw: 1, password: "b" })),
    ).not.toMatch(/"a"|"b"/);
  });
  it("keeps boolean flags even when the key looks sensitive", () => {
    expect(diffChanged({ mustChangePassword: false }, { mustChangePassword: true }).after).toEqual({
      mustChangePassword: true,
    });
  });
});
