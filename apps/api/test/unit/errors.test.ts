import { ProblemCode } from "@oneswasth/shared";
import { describe, expect, it } from "vitest";
import { AppError, PROBLEMS } from "../../src/lib/errors";

describe("problem catalog", () => {
  it.each(ProblemCode.options)("%s has an error status and a title", (code) => {
    const { status, title } = PROBLEMS[code];
    expect(status).toBeGreaterThanOrEqual(400);
    expect(status).toBeLessThan(600);
    expect(title.length).toBeGreaterThan(0);
  });

  it("AppError takes its status from the catalog, with an override", () => {
    expect(new AppError("not_found").status).toBe(404);
    expect(new AppError("validation_failed", { detail: "x" }).detail).toBe("x");
    expect(new AppError("validation_failed", { status: 413 }).status).toBe(413);
  });
});
