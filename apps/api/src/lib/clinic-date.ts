import { type SQLWrapper, sql } from "drizzle-orm";

/**
 * SQL for the calendar day (`YYYY-MM-DD`) right now in a timezone, from the database clock (ADR
 * §8). Never derive "today" from the API server's or the browser's clock.
 */
export const todayIn = (timezone: SQLWrapper | string) =>
  sql<string>`to_char(now() at time zone ${timezone}, 'YYYY-MM-DD')`;

/** Postgres `time` comes back as `09:00:00`; the API speaks `HH:MM`. */
export const toTimeOfDay = (time: string): string => time.slice(0, 5);
