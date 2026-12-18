import Fastify from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import type { ApiEnv } from "./config/env";
import { closeDb, initDb } from "./db/client";
import { loggerOptions } from "./lib/logger";
import { systemModule } from "./modules/system";
import { errorsPlugin } from "./plugins/errors";
import { genReqId, requestIdPlugin } from "./plugins/request-id";
import { securityPlugin } from "./plugins/security";
import { swaggerPlugin } from "./plugins/swagger";

/** Factory used by server.ts, integration tests and OpenAPI generation. Does not listen. */
export async function buildApp(env: ApiEnv) {
  const app = Fastify({
    logger: loggerOptions(env.LOG_LEVEL),
    requestIdHeader: false, // handled by genReqId (validates inbound ids)
    genReqId,
    trustProxy: true, // behind Railway's proxy; needed for correct client IPs in rate limiting
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // DB pool is lazy (connects on first query), so building the app needs no live DB.
  initDb(env.DATABASE_URL_API);
  app.addHook("onClose", async () => closeDb());

  await app.register(requestIdPlugin);
  await app.register(securityPlugin, { env });
  await app.register(errorsPlugin);
  await app.register(swaggerPlugin, { env });

  // Modules. Each is a Fastify plugin; versioned routes are prefixed with /v1 inside the module.
  await app.register(systemModule(env));

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
