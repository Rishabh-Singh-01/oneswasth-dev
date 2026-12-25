import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  appointmentBookingRoutes,
  appointmentListRoutes,
  appointmentProgressRoutes,
} from "./appointments.routes";

/** The appointments module's public surface: `/v1/appointments*` and a doctor's free slots. */
export const appointmentsModule: FastifyPluginAsyncZod = async (app) => {
  await app.register(appointmentListRoutes, { prefix: "/v1" });
  await app.register(appointmentBookingRoutes, { prefix: "/v1" });
  await app.register(appointmentProgressRoutes, { prefix: "/v1" });
};
