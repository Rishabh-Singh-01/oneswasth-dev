import { z } from "zod";
import { DOCUMENTS_BUCKET, StorageApiError } from "./supabase-storage";

/**
 * Lists and deletes stored files with the secret key, which the API never has: for the CLI and the
 * tests only (`documents:sweep`).
 */
export type StoredObject = { path: string; createdAt: Date };

const TIMEOUT_MS = 30_000;
const PAGE_SIZE = 1000;
/** Files per delete request. */
const DELETE_BATCH = 100;

const Listing = z.object({
  hasNext: z.boolean(),
  nextCursor: z.string().optional(),
  objects: z.array(z.object({ name: z.string(), created_at: z.coerce.date() })),
});

const batchesOf = <T>(items: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  );

export function createStorageAdmin(cfg: { url: string; secretKey: string }) {
  const base = `${cfg.url.replace(/\/$/, "")}/storage/v1/object`;

  async function send(method: "POST" | "DELETE", path: string, body: object): Promise<unknown> {
    let res: Response;
    try {
      res = await fetch(`${base}${path}`, {
        method,
        headers: {
          apikey: cfg.secretKey,
          authorization: `Bearer ${cfg.secretKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new StorageApiError("network_error", 0);
    }
    if (!res.ok) {
      throw new StorageApiError("admin_request_failed", res.status);
    }
    return res.json();
  }

  return {
    /** Every stored file, or those under `prefix`. */
    async listFiles(prefix = ""): Promise<StoredObject[]> {
      const files: StoredObject[] = [];
      let cursor: string | undefined;
      do {
        const page = Listing.parse(
          await send("POST", `/list-v2/${DOCUMENTS_BUCKET}`, {
            prefix,
            limit: PAGE_SIZE,
            with_delimiter: false,
            ...(cursor ? { cursor } : {}),
          }),
        );
        files.push(...page.objects.map((o) => ({ path: o.name, createdAt: o.created_at })));
        cursor = page.hasNext ? page.nextCursor : undefined;
      } while (cursor);
      return files;
    },
    /** For good: Storage keeps no copy. */
    async deleteFiles(paths: readonly string[]): Promise<void> {
      for (const prefixes of batchesOf(paths, DELETE_BATCH)) {
        await send("DELETE", `/${DOCUMENTS_BUCKET}`, { prefixes });
      }
    },
  };
}
