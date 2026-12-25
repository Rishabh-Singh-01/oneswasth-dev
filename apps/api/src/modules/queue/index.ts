import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { clinicDayRoutes, queueRoutes } from "./queue.routes";
import { visitProgressRoutes, visitRoutes } from "./queue.visits.routes";

// Used by `db:seed`, so the demo day goes through the same rules as a real one.
export { getBoard } from "./queue.board";
export { countOpenVisits } from "./queue.counts";
export { startConsulting } from "./queue.progress";
export { createVisit } from "./queue.visits";

/** The queue module's public surface: `/v1/visits*`, `/v1/queues*`, availability and the clinic day. */
export const queueModule: FastifyPluginAsyncZod = async (app) => {
  await app.register(visitRoutes, { prefix: "/v1" });
  await app.register(visitProgressRoutes, { prefix: "/v1" });
  await app.register(queueRoutes, { prefix: "/v1" });
  await app.register(clinicDayRoutes, { prefix: "/v1" });
};
