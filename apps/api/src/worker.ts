import { PgBoss } from "pg-boss";
import pino from "pino";
import { loadWorkerEnv } from "./config/env";
import { loggerOptions } from "./lib/logger";

const env = loadWorkerEnv();
const log = pino(loggerOptions(env.LOG_LEVEL));

const boss = new PgBoss({
  connectionString: env.DATABASE_URL_WORKER,
  schema: "pgboss",
  // Bootstrap creates + owns the schema; app_worker has no CREATE on the database.
  createSchema: false,
  application_name: "oneswasth-worker",
});
boss.on("error", (err) => log.error({ err }, "pg-boss error"));

await boss.start();

// P0 has no business jobs (P8). A heartbeat proves the worker, queue and cron path end to end.
const HEARTBEAT = "system.heartbeat";
await boss.createQueue(HEARTBEAT);
await boss.schedule(HEARTBEAT, "* * * * *");
await boss.work(HEARTBEAT, async () => {
  log.info({ version: env.version, appEnv: env.APP_ENV }, "worker alive");
});

log.info("worker started");

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    log.info({ signal }, "worker shutting down");
    boss.stop({ graceful: true }).then(
      () => process.exit(0),
      () => process.exit(1),
    );
  });
}
