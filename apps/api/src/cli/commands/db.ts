import { type Command, Option } from "commander";
import postgres from "postgres";
import { z } from "zod";
import { loadMigrateEnv, loadWorkerEnv } from "../../config/env";

/** `db:ping` needs only a DB URL, not the Supabase settings the other loaders require. */
const apiDbUrl = (): string =>
  z.object({ DATABASE_URL_API: z.string().min(1) }).parse(process.env).DATABASE_URL_API;

export function registerDbCommands(program: Command): void {
  program
    .command("db:ping")
    .description("Connect to the DB and print the connected role and server version")
    .addOption(
      new Option("--as <role>", "which connection to test")
        .choices(["api", "worker", "migrate"])
        .default("api"),
    )
    .action(async (opts: { as: "api" | "worker" | "migrate" }) => {
      const url =
        opts.as === "worker"
          ? loadWorkerEnv().DATABASE_URL_WORKER
          : opts.as === "migrate"
            ? loadMigrateEnv().DATABASE_URL_MIGRATE
            : apiDbUrl();
      const sql = postgres(url, { max: 1, prepare: false });
      try {
        const [row] = await sql<{ role: string; version: string }[]>`
          select current_user as role, version() as version`;
        console.log(`role:    ${row?.role}\nserver:  ${row?.version}`);
      } finally {
        await sql.end({ timeout: 5 });
      }
    });
}
