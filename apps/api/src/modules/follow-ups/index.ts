import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { followUpCommandRoutes, followUpListRoutes } from "./follow-ups.routes";

// Used by the demo data (`scripts/seed-local.ts`).
export { cancelFollowUp, completeFollowUp, createFollowUp } from "./follow-ups.commands";
export { listFollowUps } from "./follow-ups.lists";

/** The follow-ups module's public surface: `/v1/follow-ups*` and a patient's follow-ups. */
export const followUpsModule: FastifyPluginAsyncZod = async (app) => {
  await app.register(followUpListRoutes, { prefix: "/v1" });
  await app.register(followUpCommandRoutes, { prefix: "/v1" });
};
