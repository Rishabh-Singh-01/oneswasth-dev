import postgres from "postgres";
import { URLS } from "./env";

export async function setup() {
  const sql = postgres(URLS.api, { max: 1, connect_timeout: 5 });
  try {
    await sql`select 1`;
    const [row] = await sql`select to_regprocedure('app.current_clinic_id()') as fn`;
    if (!row?.fn) {
      throw new Error("app.current_clinic_id() missing (migrations not applied)");
    }
  } catch (err) {
    throw new Error(
      `Integration DB not ready (${(err as Error).message}). Run: pnpm db:start && pnpm db:bootstrap && pnpm db:migrate`,
    );
  } finally {
    await sql.end({ timeout: 2 });
  }
}
