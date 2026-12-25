import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { dateExceptionRoutes } from "./clinic.exceptions.routes";
import { hoursRoutes } from "./clinic.hours.routes";
import { clinicRoutes } from "./clinic.routes";

export { getHours, updateHours } from "./clinic.hours"; // `db:seed`
export { loadSetupFacts, lockClinicForSetup, refreshSetupStatus } from "./clinic.setup";
export { clinicDateOf } from "./clinic.today";

/** The clinic module's public surface: `/v1/clinic*`, plus the setup and date helpers other modules need. */
export const clinicModule: FastifyPluginAsyncZod = async (app) => {
  await app.register(clinicRoutes, { prefix: "/v1" });
  await app.register(hoursRoutes, { prefix: "/v1" });
  await app.register(dateExceptionRoutes, { prefix: "/v1" });
};
