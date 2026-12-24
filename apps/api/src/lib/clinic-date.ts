import { sql } from "drizzle-orm";
import type { Tx } from "../db/with-clinic-tx";

/**
 * The clinic's calendar day (`YYYY-MM-DD`) right now, from the database clock in the clinic's
 * timezone (ADR §8). Never derive "today" from the API server's or the browser's clock.
 */
export async function clinicToday(tx: Tx, timezone: string): Promise<string> {
  const rows = await tx.execute<{ today: string }>(
    sql`select to_char(now() at time zone ${timezone}, 'YYYY-MM-DD') as today`,
  );
  const today = rows[0]?.today;
  if (!today) {
    throw new Error("could not read the clinic date");
  }
  return today;
}

/** Postgres `time` comes back as `09:00:00`; the API speaks `HH:MM`. */
export const toTimeOfDay = (time: string): string => time.slice(0, 5);
