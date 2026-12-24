import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { ApiEnv } from "../../config/env";
import { pingDb } from "../../db/health";

const HealthResponse = z.object({
  status: z.enum(["ok", "degraded"]),
  db: z.enum(["ok", "down"]),
  version: z.string(),
});

/** Per address: far above what Railway and an uptime monitor send. */
const PROBES_PER_MINUTE = 60;

/** Unprefixed: GET /health (no auth). */
export const healthRoutes =
  (env: ApiEnv): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      "/health",
      {
        config: { rateLimit: { max: PROBES_PER_MINUTE } },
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
