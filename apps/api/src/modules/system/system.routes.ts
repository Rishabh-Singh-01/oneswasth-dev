import { HelloResponse } from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { ApiEnv } from "../../config/env";
import { pingDb } from "../../db/health";
import { publicAccess } from "../../plugins/auth";

const HealthResponse = z.object({
  status: z.enum(["ok", "degraded"]),
  db: z.enum(["ok", "down"]),
  version: z.string(),
});

/** Unprefixed: GET /health (no auth, excluded from rate limiting). */
export const healthRoutes =
  (env: ApiEnv): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      "/health",
      {
        config: { rateLimit: false },
        schema: { response: { 200: HealthResponse, 503: HealthResponse } },
      },
      async (_req, reply) => {
        const dbOk = await pingDb();
        return reply.status(dbOk ? 200 : 503).send({
          status: dbOk ? "ok" : "degraded",
          db: dbOk ? "ok" : "down",
          version: env.version,
        });
      },
    );
  };

/** Under /v1: GET /v1/hello. */
export const helloRoutes =
  (env: ApiEnv): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      "/hello",
      { config: { access: publicAccess }, schema: { response: { 200: HelloResponse } } },
      async () => ({
        message: "Hello from OneSwasth",
        env: env.APP_ENV,
        version: env.version,
      }),
    );
  };
