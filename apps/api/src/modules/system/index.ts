import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { ApiEnv } from "../../config/env";
import { healthRoutes } from "./system.routes";

/** The module's only public surface: the unprefixed `/health` probe. */
export const systemModule =
  (env: ApiEnv): FastifyPluginAsyncZod =>
  async (app) => {
    await app.register(healthRoutes(env));
  };
