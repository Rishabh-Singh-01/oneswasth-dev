import { z } from "zod";

/** Default and maximum page size for list endpoints (API-LIST-1). */
const DEFAULT_PAGE_LIMIT = 50;
const MAX_PAGE_LIMIT = 100;

/**
 * Keyset (cursor) pagination query: `?cursor=&limit=`. The cursor is opaque to clients; the API
 * encodes the sort key plus `id` into it (ADR §8).
 */
export const CursorQuery = z.object({
  cursor: z.string().max(512).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(DEFAULT_PAGE_LIMIT),
});
export type CursorQuery = z.infer<typeof CursorQuery>;

/** A page of `item`s. `nextCursor` is omitted on the last page. */
export const cursorPage = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    nextCursor: z.string().optional(),
  });
