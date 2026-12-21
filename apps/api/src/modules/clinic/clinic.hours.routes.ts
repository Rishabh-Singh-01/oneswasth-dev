import { ClinicHoursResponse, Problem, UpdateClinicHoursRequest } from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { guardedSchema, setupAccess } from "../../plugins/auth";
import * as service from "./clinic.service";

const tags = ["clinic"];

/** `/v1/clinic/hours`: the clinic's weekly opening hours. */
export const hoursRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/clinic/hours",
    {
      config: { access: setupAccess("owner", "receptionist", "doctor") },
      schema: guardedSchema({
        tags,
        summary: "The clinic's weekly opening hours",
        response: { 200: ClinicHoursResponse },
      }),
    },
    async (req) => service.getHours(req.ctx),
  );

  app.patch(
    "/clinic/hours",
    {
      config: { access: setupAccess("owner") },
      schema: guardedSchema({
        tags,
        summary: "Replace the clinic's weekly opening hours",
        body: UpdateClinicHoursRequest,
        response: { 200: ClinicHoursResponse, 409: Problem },
      }),
    },
    async (req) => service.updateHours(req.ctx, req.body),
  );
};
