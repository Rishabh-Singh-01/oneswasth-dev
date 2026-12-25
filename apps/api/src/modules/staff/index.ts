import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { doctorRoutes } from "./staff.doctors.routes";
import { doctorExceptionRoutes } from "./staff.exceptions.routes";
import { receptionistRoutes } from "./staff.receptionists.routes";
import { doctorStatusRoutes } from "./staff.status.routes";

/** The staff module's public surface: `/v1/doctors*` and `/v1/receptionists*`. */
export const staffModule: FastifyPluginAsyncZod = async (app) => {
  await app.register(doctorRoutes, { prefix: "/v1" });
  await app.register(doctorStatusRoutes, { prefix: "/v1" });
  await app.register(doctorExceptionRoutes, { prefix: "/v1" });
  await app.register(receptionistRoutes, { prefix: "/v1" });
};
