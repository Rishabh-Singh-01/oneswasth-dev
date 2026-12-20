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

/** Sets every given value in ONE statement (`is_local = true`: gone at commit or rollback). */
export async function setTxContext(tx: Tx, ctx: TxContext): Promise<void> {
  const calls: SQL[] = [];
  for (const [key, name] of SETTINGS) {
    const value = ctx[key];
    if (value) {
      calls.push(sql`set_config(${name}, ${value}, true)`);
    }
  }
  if (calls.length === 0) {
    return;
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
