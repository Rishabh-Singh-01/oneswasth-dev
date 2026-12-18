import { sql } from "drizzle-orm";
import { type Db, getDb } from "./client";

export type ClinicCtx = { clinicId: string; userId: string; requestId?: string };
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * The only DB entry point for routes. Sets transaction-local (`is_local = true`) context so
 * RLS policies using app.current_clinic_id()/current_user_id() see it, and it can't leak to
 * another request on a pooled connection.
 */
export function withClinicTx<T>(ctx: ClinicCtx, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return getDb().transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('app.clinic_id', ${ctx.clinicId}, true),
                 set_config('app.user_id',   ${ctx.userId},   true)`,
    );
    return fn(tx);
  });
}
