import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { clinicDayRoutes, queueRoutes } from "./queue.routes";
import { visitProgressRoutes, visitRoutes } from "./queue.visits.routes";

export { assertPatientExists, assertVisitOfPatient, ownDoctorIdOf } from "./queue.access";
// Used by the staff, visits, appointments and follow-ups modules, and by `db:seed`, so the demo day follows the real rules.
export { getBoard, loadVisit } from "./queue.board";
export { countOpenVisits } from "./queue.counts";
export { lockActiveDoctor, lockVisit } from "./queue.locks";
export { cancelArrival, completeVisit, startConsulting } from "./queue.progress";
export { createVisit } from "./queue.visits";

/** The queue module's public surface: `/v1/visits*`, `/v1/queues*`, availability and the clinic day. */
export const queueModule: FastifyPluginAsyncZod = async (app) => {
  await app.register(visitRoutes, { prefix: "/v1" });
  await app.register(visitProgressRoutes, { prefix: "/v1" });
  await app.register(queueRoutes, { prefix: "/v1" });
  await app.register(clinicDayRoutes, { prefix: "/v1" });
};
