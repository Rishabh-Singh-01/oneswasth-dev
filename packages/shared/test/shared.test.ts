import { describe, expect, it } from "vitest";
import { z } from "zod";
import { CursorQuery, cursorPage, newId, ProblemCode, Uuid } from "../src";
import { en } from "../src/i18n";
import { devResources } from "../src/i18n/dev";
import { enApp } from "../src/i18n/en-app";
import { hi } from "../src/i18n/hi";

const texts = { ...en, ...enApp };
const namespaces = Object.keys(texts) as (keyof typeof texts)[];

const keys = (o: Record<string, unknown>, p = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === "object" ? keys(v as Record<string, unknown>, `${p}${k}.`) : [`${p}${k}`],
  );

describe("i18n", () => {
  it("en and hi have identical key sets per namespace", () => {
    expect(Object.keys(hi).sort()).toEqual([...namespaces].sort());
    for (const ns of namespaces) {
      expect(keys(hi[ns]).sort()).toEqual(keys(texts[ns]).sort());
    }
    expect(keys(devResources.hi).sort()).toEqual(keys(devResources.en).sort());
  });
  it("every ProblemCode has an errors.* key in both languages", () => {
    for (const code of ProblemCode.options) {
      expect(en.errors).toHaveProperty(code);
      expect(hi.errors).toHaveProperty(code);
    }
  });
});

describe("cursor pagination", () => {
  it("applies the default limit and no cursor", () => {
    expect(CursorQuery.parse({})).toEqual({ limit: 50 });
  });
  it("coerces the limit from a query string and keeps the cursor", () => {
    expect(CursorQuery.parse({ cursor: "abc", limit: "25" })).toEqual({ cursor: "abc", limit: 25 });
  });
  it("accepts the limit bounds and rejects values outside them", () => {
    expect(CursorQuery.safeParse({ limit: 1 }).success).toBe(true);
    expect(CursorQuery.safeParse({ limit: 100 }).success).toBe(true);
    expect(CursorQuery.safeParse({ limit: 0 }).success).toBe(false);
    expect(CursorQuery.safeParse({ limit: 101 }).success).toBe(false);
    expect(CursorQuery.safeParse({ limit: 1.5 }).success).toBe(false);
  });
  it("rejects a cursor longer than 512 characters", () => {
    expect(CursorQuery.safeParse({ cursor: "a".repeat(512) }).success).toBe(true);
    expect(CursorQuery.safeParse({ cursor: "a".repeat(513) }).success).toBe(false);
  });
  it("cursorPage wraps items and omits nextCursor on the last page", () => {
    const page = cursorPage(z.string());
    expect(page.parse({ items: ["a"] })).toEqual({ items: ["a"] });
    expect(page.parse({ items: ["a"], nextCursor: "next" }).nextCursor).toBe("next");
    expect(page.safeParse({ items: [1] }).success).toBe(false);
  });
});

describe("newId", () => {
  it("is a v7 uuid", () => {
    const id = newId();
    expect(Uuid.safeParse(id).success).toBe(true);
    expect(id[14]).toBe("7");
  });
  it("is sortable across time", async () => {
    const a = newId();
    await new Promise((r) => setTimeout(r, 3));
    const b = newId();
    expect(a < b).toBe(true);
  });
});
