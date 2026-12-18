import { describe, expect, it } from "vitest";
import { z } from "zod";
import { newId, PaginationQuery, ProblemCode, paginated, UuidSchema } from "../src";
import { resources } from "../src/i18n";

const keys = (o: Record<string, unknown>, p = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === "object" ? keys(v as Record<string, unknown>, `${p}${k}.`) : [`${p}${k}`],
  );

describe("i18n", () => {
  it("en and hi have identical key sets per namespace", () => {
    for (const ns of ["common", "errors"] as const) {
      expect(keys(resources.hi[ns]).sort()).toEqual(keys(resources.en[ns]).sort());
    }
  });
  it("every ProblemCode has an errors.* key in both languages", () => {
    for (const code of ProblemCode.options) {
      expect(resources.en.errors).toHaveProperty(code);
      expect(resources.hi.errors).toHaveProperty(code);
    }
  });
});

describe("pagination", () => {
  it("applies defaults", () => {
    expect(PaginationQuery.parse({})).toEqual({ page: 1, pageSize: 20 });
  });
  it("coerces strings and enforces limits", () => {
    expect(PaginationQuery.parse({ page: "3", pageSize: "50" })).toEqual({ page: 3, pageSize: 50 });
    expect(PaginationQuery.safeParse({ page: 0 }).success).toBe(false);
    expect(PaginationQuery.safeParse({ pageSize: 101 }).success).toBe(false);
    expect(PaginationQuery.safeParse({ pageSize: 0 }).success).toBe(false);
  });
  it("paginated wraps items", () => {
    const s = paginated(z.string());
    expect(s.parse({ items: ["a"], page: 1, pageSize: 20, total: 1 }).items).toEqual(["a"]);
  });
});

describe("newId", () => {
  it("is a v7 uuid", () => {
    const id = newId();
    expect(UuidSchema.safeParse(id).success).toBe(true);
    expect(id[14]).toBe("7");
  });
  it("is sortable across time", async () => {
    const a = newId();
    await new Promise((r) => setTimeout(r, 3));
    const b = newId();
    expect(a < b).toBe(true);
  });
});
