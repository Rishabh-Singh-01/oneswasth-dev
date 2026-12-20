import { type Command, Option } from "commander";
import postgres from "postgres";
import { loadApiDbEnv, loadMigrateEnv, loadWorkerEnv } from "../../config/env";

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
      const urlFor = {
        api: () => loadApiDbEnv().DATABASE_URL_API,
        worker: () => loadWorkerEnv().DATABASE_URL_WORKER,
        migrate: () => loadMigrateEnv().DATABASE_URL_MIGRATE,
      } satisfies Record<typeof opts.as, () => string>;
      const url = urlFor[opts.as]();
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
