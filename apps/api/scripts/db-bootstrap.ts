import postgres from "postgres";
import { assertLocal, bootstrapLocal, LOCAL_ADMIN_URL } from "./lib/local-db";

assertLocal(LOCAL_ADMIN_URL);
const sql = postgres(LOCAL_ADMIN_URL, { max: 1, onnotice: () => undefined });
try {
  await bootstrapLocal(sql);
  console.log("bootstrap complete (local dev passwords set)");
} finally {
  await sql.end({ timeout: 5 });
}
