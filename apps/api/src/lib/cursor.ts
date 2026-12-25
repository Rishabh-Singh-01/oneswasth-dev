import { Uuid } from "@oneswasth/shared";
import { z } from "zod";
import { AppError } from "./errors";

/** Keyset position: the sort column's value (as text) and the row id as the tie-break. */
export type CursorPosition = { sortKey: string; id: string };

const AnyKey = z.string().max(200);
const Position = z.strictObject({ k: AnyKey, i: Uuid });

/** A patient or visit number as a cursor carries it: the columns are Postgres `integer`s. */
export const NumberKey = z
  .string()
  .regex(/^\d{1,10}$/)
  .transform(Number)
  .refine((n) => n <= 2_147_483_647);

/** Opaque base64url token for `?cursor=` (API-LIST-1). */
export function encodeCursor(pos: CursorPosition): string {
  return Buffer.from(JSON.stringify({ k: pos.sortKey, i: pos.id })).toString("base64url");
}

/**
 * Throws `validation_failed` for anything that is not a token we issued. A client can forge the
 * sort key, so a query that uses it passes `sortKey`, the schema of that column's values. Lists
 * that page by `id` alone leave it out.
 */
export function decodeCursor<K = string>(
  cursor: string,
  sortKey?: z.ZodType<K, string>,
): { sortKey: K; id: string } {
  try {
    const parsed = Position.parse(JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")));
    return { sortKey: (sortKey ?? AnyKey).parse(parsed.k) as K, id: parsed.i };
  } catch {
    throw new AppError("validation_failed", { detail: "Invalid cursor" });
  }
}

/**
 * Splits `limit + 1` fetched rows into the page and its `nextCursor` (omitted on the last page).
 * Queries fetch one extra row to know whether another page exists.
 */
export function pageOf<T extends { id: string }>(
  rows: T[],
  limit: number,
  sortKeyOf: (row: T) => string,
): { items: T[]; nextCursor?: string } {
  if (rows.length <= limit) {
    return { items: rows };
  }
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return last
    ? { items, nextCursor: encodeCursor({ sortKey: sortKeyOf(last), id: last.id }) }
    : { items };
}
