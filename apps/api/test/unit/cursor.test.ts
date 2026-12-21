import { newId } from "@oneswasth/shared";
import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor, pageOf } from "../../src/lib/cursor";
import { AppError } from "../../src/lib/errors";

describe("cursor", () => {
  it("round-trips the sort key and id, as URL-safe base64", () => {
    const pos = { sortKey: "2026-12-25", id: newId() };
    const token = encodeCursor(pos);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeCursor(token)).toEqual(pos);
  });

  it("keeps sort keys with unicode, quotes and separators intact", () => {
    const pos = { sortKey: 'आशा "Rao" | 12:30', id: newId() };
    expect(decodeCursor(encodeCursor(pos))).toEqual(pos);
  });

  it.each([
    ["not base64 json", "!!!"],
    ["empty", ""],
    ["json of the wrong shape", Buffer.from('{"k":1,"i":"x"}').toString("base64url")],
    ["an id that is not a uuid", Buffer.from('{"k":"a","i":"nope"}').toString("base64url")],
    ["extra keys", Buffer.from(`{"k":"a","i":"${newId()}","x":1}`).toString("base64url")],
    ["a json array", Buffer.from("[]").toString("base64url")],
  ])("rejects %s with validation_failed", (_name, token) => {
    expect(() => decodeCursor(token)).toThrow(AppError);
    try {
      decodeCursor(token);
    } catch (err) {
      expect((err as AppError).code).toBe("validation_failed");
      expect((err as AppError).status).toBe(400);
    }
  });
});

describe("pageOf", () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: newId(), name: `n${i}` }));

  it("returns everything and no cursor when the rows fit in the limit", () => {
    const r = rows(3);
    expect(pageOf(r, 3, (x) => x.name)).toEqual({ items: r });
    expect(pageOf([], 3, (x: { id: string; name: string }) => x.name)).toEqual({ items: [] });
  });

  it("trims the extra row and points the cursor at the last item kept", () => {
    const r = rows(4); // limit 3 + 1 extra
    const page = pageOf(r, 3, (x) => x.name);
    expect(page.items).toEqual(r.slice(0, 3));
    expect(decodeCursor(page.nextCursor as string)).toEqual({ sortKey: "n2", id: r[2]?.id });
  });
});
