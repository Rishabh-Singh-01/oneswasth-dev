import { type SQL, sql } from "drizzle-orm";
import { type Db, getDb } from "./client";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Transaction-local settings that RLS policies read. This file is the ONLY place that calls
 * `set_config` or names the `app.lookup_*` settings (a unit test enforces it).
 *
 * Residual risk (ADR §2): any `app_api` session could set the two lookup settings and so see one
 * clinic or user row. Nothing in the API does; `withAdminLookupTx` is import-restricted to the CLI
 * and platform services by depcruise.
 */
export type TxContext = {
  clinicId?: string;
  userId?: string;
  lookupClinicCode?: string;
  lookupMobile?: string;
};

const SETTINGS: ReadonlyArray<readonly [keyof TxContext, string]> = [
  ["clinicId", "app.clinic_id"],
  ["userId", "app.user_id"],
  ["lookupClinicCode", "app.lookup_clinic_code"],
  ["lookupMobile", "app.lookup_mobile"],
];

/**
 * Time limits of every transaction (BE-TX-1), so a stuck query or a lock held elsewhere cannot use
 * up the small pool. Set here, not on the role: they then need no change to the database and work
 * through the transaction pooler. The error plugin turns either into a 503.
 */
const LIMITS: ReadonlyArray<readonly [string, string]> = [
  ["statement_timeout", "10s"],
  ["lock_timeout", "5s"],
];

/** Sets the limits and every given value in ONE statement (`is_local = true`: gone at commit or rollback). */
export async function setTxContext(tx: Tx, ctx: TxContext): Promise<void> {
  const calls: SQL[] = LIMITS.map(([name, value]) => sql`set_config(${name}, ${value}, true)`);
  for (const [key, name] of SETTINGS) {
    const value = ctx[key];
    if (value) {
      calls.push(sql`set_config(${name}, ${value}, true)`);
    }
  }
  await tx.execute(sql`select ${sql.join(calls, sql`, `)}`);
}

/**
 * A transaction where ONLY `app.user_id` is set: RLS shows the user their own rows and nothing
 * else. Used to load the auth context before the clinic is known.
 */
export function withUserTx<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return getDb().transaction(async (tx) => {
    await setTxContext(tx, { userId });
    return fn(tx);
  });
}
