import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { correctionRoutes } from "./patients.corrections.routes";
import { registrationRoutes } from "./patients.registration.routes";
import { patientRoutes } from "./patients.routes";

// Used by `db:seed`, so demo patients go through the same rules as real ones.
export { findDuplicates } from "./patients.duplicates";
export { registerPatient } from "./patients.registration";
export { getPatientCount } from "./patients.service";

/** The patients module's public surface: `/v1/patients*` and `/v1/patient-corrections*`. */
export const patientsModule: FastifyPluginAsyncZod = async (app) => {
  await app.register(patientRoutes, { prefix: "/v1" });
  await app.register(registrationRoutes, { prefix: "/v1" });
  await app.register(correctionRoutes, { prefix: "/v1" });
};
