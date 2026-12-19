import { buildApp } from "./app";
import { loadApiEnv } from "./config/env";
import { onShutdown } from "./lib/shutdown";

const env = loadApiEnv();
const app = await buildApp(env);

onShutdown(app.log, () => app.close());

try {
  await app.listen({ host: env.HOST, port: env.PORT });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
