import type { Role } from "@oneswasth/shared";
import { sql } from "drizzle-orm";
import { type Db, getDb } from "./client";

type ActorKind = "user" | "platform_admin" | "system";

/**
 * Who is acting, and on which clinic. Built by the auth pipeline for requests (`actorKind: "user"`),
 * by `withAdminTx` for the CLI, and by the worker for background jobs.
 * `roles` is every active role the actor holds; it is copied into audit rows as `actor_roles`.
 */
export type ClinicCtx = {
  clinicId: string;
  userId: string | null;
  roles: readonly Role[];
  actorKind: ActorKind;
  requestId?: string;
};
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * The only DB entry point for routes. Sets transaction-local (`is_local = true`) context so
 * RLS policies using app.current_clinic_id()/current_user_id() see it, and it can't leak to
 * another request on a pooled connection. `app.user_id` is set only when there is a user.
 */
export function withClinicTx<T>(ctx: ClinicCtx, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.clinic_id', ${ctx.clinicId}, true)`);
    if (ctx.userId !== null) {
      await tx.execute(sql`select set_config('app.user_id', ${ctx.userId}, true)`);
    }
    return fn(tx);
  });
}
