import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { clinicDayRoutes, queueRoutes } from "./queue.routes";
import { visitProgressRoutes, visitRoutes } from "./queue.visits.routes";

export { countOpenVisits } from "./queue.counts";

/** The queue module's public surface: `/v1/visits*`, `/v1/queues*`, availability and the clinic day. */
export const queueModule: FastifyPluginAsyncZod = async (app) => {
  await app.register(visitRoutes, { prefix: "/v1" });
  await app.register(visitProgressRoutes, { prefix: "/v1" });
  await app.register(queueRoutes, { prefix: "/v1" });
  await app.register(clinicDayRoutes, { prefix: "/v1" });
};
