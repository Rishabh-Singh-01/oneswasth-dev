import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { visitDetailRoutes } from "./visits.routes";

// Used by `db:seed`, so demo notes go through the same rules as real ones.
export { addNote } from "./visits.notes";
export { lastVisitsOf, recentlySeenBy } from "./visits.recent";

/**
 * The visits module's public surface: a visit with its notes, and a patient's visit history. The
 * queue module owns the commands that change a visit.
 */
export const visitsModule: FastifyPluginAsyncZod = async (app) => {
  await app.register(visitDetailRoutes, { prefix: "/v1" });
};
