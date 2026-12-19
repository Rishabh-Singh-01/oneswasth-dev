import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { ApiEnv } from "../../config/env";
import { pingDb } from "../../db/health";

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
