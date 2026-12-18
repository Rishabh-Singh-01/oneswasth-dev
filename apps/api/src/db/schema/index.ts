import { pgSchema } from "drizzle-orm/pg-core";

/** All application tables live in the `app` schema (not exposed via the Supabase Data API). */
export const app = pgSchema("app");

// Tables arrive in P1+. One file per module: `schema/<module>.ts`, re-exported here.
