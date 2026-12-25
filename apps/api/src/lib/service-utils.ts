import type { ClinicCtx } from "../db/with-clinic-tx";
import { AppError } from "./errors";

/** The fields of a PATCH body that were sent (omitted = unchanged; `null` is kept, it clears). */
export function definedFields<T extends object>(
  patch: T,
): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };
}

/** The signed-in user behind a request. Routes behind the pipeline always have one. */
export function actorOf(ctx: ClinicCtx): string {
  if (!ctx.userId) {
    throw new Error("this action needs a signed-in user");
  }
  return ctx.userId;
}

/** Refuses an edit of a record that someone else changed since it was read. */
export function assertVersion(actual: number, expected: number): void {
  if (actual !== expected) {
    throw new AppError("stale_version");
  }
}

/** A create whose client-sent id belongs to another record. */
export const idInUse = () =>
  new AppError("validation_failed", { detail: "The id is already in use" });

/** Whether two plain values differ. Objects must list their keys in the same order. */
export const hasChanges = (before: unknown, after: unknown): boolean =>
  JSON.stringify(before) !== JSON.stringify(after);
