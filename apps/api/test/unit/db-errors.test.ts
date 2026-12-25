import { describe, expect, it } from "vitest";
import { isDbUnavailable, mapDbError } from "../../src/lib/db-errors";
import { AppError } from "../../src/lib/errors";

const pg = (code: string, constraint_name: string) =>
  Object.assign(new Error("db"), { code, constraint_name });
const map = {
  some_unique_key: () => new AppError("date_exception_exists"),
  some_fkey: () => new AppError("not_found"),
};

describe("mapDbError", () => {
  it("maps a unique violation by constraint name", () => {
    const mapped = mapDbError(pg("23505", "some_unique_key"), map);
    expect(mapped).toBeInstanceOf(AppError);
    expect((mapped as AppError).code).toBe("date_exception_exists");
  });

  it("maps a foreign-key violation", () => {
    expect((mapDbError(pg("23503", "some_fkey"), map) as AppError).code).toBe("not_found");
  });

  it("looks through a wrapping error (the ORM wraps driver errors in `cause`)", () => {
    const wrapped = new Error("Failed query", { cause: pg("23505", "some_unique_key") });
    expect((mapDbError(wrapped, map) as AppError).code).toBe("date_exception_exists");
  });

  it("returns an unlisted constraint, another SQLSTATE, and a non-DB error unchanged", () => {
    const other = pg("23505", "other_key");
    expect(mapDbError(other, map)).toBe(other);
    const check = pg("23514", "some_unique_key");
    expect(mapDbError(check, map)).toBe(check);
    const plain = new Error("boom");
    expect(mapDbError(plain, map)).toBe(plain);
    expect(mapDbError(undefined, map)).toBeUndefined();
  });
});

describe("isDbUnavailable", () => {
  const failed = (code: string) =>
    new Error("Failed query", { cause: Object.assign(new Error("x"), { code }) });

  it.each([
    "57014", // statement_timeout
    "55P03", // lock_timeout
    "57P01", // the server is shutting down
    "57P03", // the server is starting
    "53300", // too many connections
    "ECONNREFUSED",
    "ECONNRESET",
    "ENOTFOUND",
    "CONNECT_TIMEOUT",
    "CONNECTION_CLOSED",
  ])("%s: the client may try again", (code) => {
    expect(isDbUnavailable(failed(code))).toBe(true);
  });

  it("a refused statement or a bug is not an outage", () => {
    for (const code of ["23505", "42P01", "28P01"]) {
      expect(isDbUnavailable(failed(code))).toBe(false);
    }
    expect(isDbUnavailable(new Error("boom"))).toBe(false);
  });
});
