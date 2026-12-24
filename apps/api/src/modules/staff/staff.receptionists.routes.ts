import {
  Problem,
  ReceptionistListQuery,
  ReceptionistListResponse,
  ReceptionistSummary,
  Uuid,
} from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { guardedSchema, setupAccess } from "../../plugins/auth";
import * as service from "./staff.receptionists";

const tags = ["staff"];
const ownerOnly = setupAccess("owner");
const receptionistParams = z.object({ receptionistId: Uuid });
const conflict = { 404: Problem, 409: Problem };

/** `/v1/receptionists*`: the list, and deactivating or reactivating the role. */
export const receptionistRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/receptionists",
    {
      config: { access: setupAccess("owner", "receptionist", "doctor") },
      schema: guardedSchema({
        tags,
        summary: "The clinic's receptionists, newest first",
        querystring: ReceptionistListQuery,
        response: { 200: ReceptionistListResponse },
      }),
    },
    async (req) => service.listReceptionists(req.ctx, req.query),
  );

  app.post(
    "/receptionists/:receptionistId/deactivate",
    {
      config: { access: ownerOnly },
      schema: guardedSchema({
        tags,
        summary: "Deactivate the receptionist role (the user account stays)",
        params: receptionistParams,
        response: { 200: ReceptionistSummary, ...conflict },
      }),
    },
    async (req) => service.setReceptionistStatus(req.ctx, req.params.receptionistId, "deactivated"),
  );

  app.post(
    "/receptionists/:receptionistId/reactivate",
    {
      config: { access: ownerOnly },
      schema: guardedSchema({
        tags,
        summary: "Reactivate the receptionist role",
        params: receptionistParams,
        response: { 200: ReceptionistSummary, ...conflict },
      }),
    },
    async (req) => service.setReceptionistStatus(req.ctx, req.params.receptionistId, "active"),
  );
};
