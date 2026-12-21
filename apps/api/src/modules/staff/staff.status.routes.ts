import { DeactivationImpact, DoctorDetail, Problem, Uuid } from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { guardedSchema, setupAccess } from "../../plugins/auth";
import * as service from "./staff.service";

const tags = ["staff"];
const ownerOnly = setupAccess("owner");
const doctorParams = z.object({ doctorId: Uuid });
const conflict = { 404: Problem, 409: Problem };

/** Doctor deactivation: the impact preview, then deactivate and reactivate the role. */
export const doctorStatusRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/doctors/:doctorId/deactivation-impact",
    {
      config: { access: ownerOnly },
      schema: guardedSchema({
        tags,
        summary: "What deactivating this doctor would change",
        params: doctorParams,
        response: { 200: DeactivationImpact, 404: Problem },
      }),
    },
    async (req) => service.getDeactivationImpact(req.ctx, req.params.doctorId),
  );

  app.post(
    "/doctors/:doctorId/deactivate",
    {
      config: { access: ownerOnly },
      schema: guardedSchema({
        tags,
        summary: "Deactivate the doctor role (the user account stays)",
        params: doctorParams,
        response: { 200: DoctorDetail, ...conflict },
      }),
    },
    async (req) => service.setDoctorStatus(req.ctx, req.params.doctorId, "deactivated"),
  );

  app.post(
    "/doctors/:doctorId/reactivate",
    {
      config: { access: ownerOnly },
      schema: guardedSchema({
        tags,
        summary: "Reactivate the doctor role",
        params: doctorParams,
        response: { 200: DoctorDetail, ...conflict },
      }),
    },
    async (req) => service.setDoctorStatus(req.ctx, req.params.doctorId, "active"),
  );
};
