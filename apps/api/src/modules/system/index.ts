import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { ApiEnv } from "../../config/env";
import { healthRoutes, helloRoutes } from "./system.routes";

/** The module's only public surface. `/health` is unprefixed, `/v1/hello` is versioned. */
export const systemModule =
  (env: ApiEnv): FastifyPluginAsyncZod =>
  async (app) => {
    await app.register(healthRoutes(env));
    await app.register(helloRoutes(env), { prefix: "/v1" });
  };
