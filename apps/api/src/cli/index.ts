import { Command, Option } from "commander";
import postgres from "postgres";
import { z } from "zod";
import { loadMigrateEnv, loadWorkerEnv } from "../config/env";

/** `db:ping` needs only a DB URL, not the Supabase settings the other loaders require. */
const dbUrlOnly = (key: "DATABASE_URL_API"): string =>
  z.object({ [key]: z.string().min(1) }).parse(process.env)[key] as string;

const program = new Command().name("oneswasth").description("OneSwasth admin CLI");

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
          : dbUrlOnly("DATABASE_URL_API");
    const sql = postgres(url, { max: 1, prepare: false });
    try {
      const [row] = await sql<{ role: string; version: string }[]>`
        select current_user as role, version() as version`;
      console.log(`role:    ${row?.role}\nserver:  ${row?.version}`);
    } finally {
      await sql.end({ timeout: 5 });
    }
  });

// P1 adds clinic:create and the other admin commands.
await program.parseAsync();
