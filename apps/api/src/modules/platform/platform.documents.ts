import { Uuid } from "@oneswasth/shared";
import { withAdminTx } from "../../db/with-admin-tx";
import type { StoredObject } from "../../lib/supabase-storage-admin";
import type { PlatformCtx } from "./platform.lookup";
import * as repo from "./platform.repo";

/** An upload may still be confirmed for a while; after a day nobody is waiting for it. */
const MIN_AGE_MS = 24 * 60 * 60 * 1000;

const clinicOf = (path: string): string | undefined => {
  const [root, clinicId] = path.split("/");
  return root === "clinic" && Uuid.safeParse(clinicId).success ? clinicId : undefined;
};

type Sorted = {
  /** Uploaded over a day ago and never confirmed: no document has them. */
  leftOver: string[];
  /**
   * Of a clinic this database does not have. Never deleted: more likely, the command was given
   * the database of one environment and the Storage of another.
   */
  unknown: string[];
};

/** Tells the files that no document has from the rest. Reads only. */
async function findLeftOverFiles(
  { scope }: PlatformCtx,
  { objects, now = new Date() }: { objects: readonly StoredObject[]; now?: Date },
): Promise<Sorted> {
  const byClinic = new Map<string, StoredObject[]>();
  const result: Sorted = { leftOver: [], unknown: [] };
  for (const object of objects) {
    const clinicId = clinicOf(object.path);
    if (clinicId) {
      byClinic.set(clinicId, [...(byClinic.get(clinicId) ?? []), object]);
    } else {
      result.unknown.push(object.path);
    }
  }
  for (const [clinicId, files] of byClinic) {
    const paths = files.map((f) => f.path);
    const known = await withAdminTx(scope(clinicId), async (tx) =>
      (await repo.clinicById(tx, clinicId))
        ? new Set<string>(await repo.selectKnownPaths(tx, clinicId, paths))
        : undefined,
    );
    if (!known) {
      result.unknown.push(...paths);
      continue;
    }
    const isOld = (f: StoredObject) => now.getTime() - f.createdAt.getTime() > MIN_AGE_MS;
    result.leftOver.push(...files.filter((f) => !known.has(f.path) && isOld(f)).map((f) => f.path));
  }
  return result;
}

export const createDocumentSupport = (ctx: PlatformCtx) => ({
  findLeftOverFiles: (input: Parameters<typeof findLeftOverFiles>[1]) =>
    findLeftOverFiles(ctx, input),
});
