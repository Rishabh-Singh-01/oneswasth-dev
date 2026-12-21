import type { ClinicCtx } from "../db/with-clinic-tx";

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
