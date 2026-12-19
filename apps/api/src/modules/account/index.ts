import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { accountRoutes } from "./account.routes";
import type { AccountAuth } from "./account.service";

export type { AccountAuth };

/** The account module's only public surface: `/v1/me*`. */
export const accountModule =
  (deps: { auth: AccountAuth }): FastifyPluginAsyncZod =>
  async (app) => {
    await app.register(accountRoutes(deps), { prefix: "/v1" });
  };
