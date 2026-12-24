import {
  CreateDateExceptionRequest,
  DateException,
  DateExceptionListQuery,
  DateExceptionListResponse,
  Problem,
  Uuid,
} from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { guardedSchema, setupAccess } from "../../plugins/auth";
import * as service from "./clinic.exceptions";

const tags = ["clinic"];

/** `/v1/clinic/date-exceptions*`: holidays and special-hours days. */
export const dateExceptionRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/clinic/date-exceptions",
    {
      config: { access: setupAccess("owner", "receptionist", "doctor") },
      schema: guardedSchema({
        tags,
        summary: "Upcoming holidays and special-hours days",
        querystring: DateExceptionListQuery,
        response: { 200: DateExceptionListResponse },
      }),
    },
    async (req) => service.listDateExceptions(req.ctx, req.query),
  );

  app.post(
    "/clinic/date-exceptions",
    {
      config: { access: setupAccess("owner") },
      schema: guardedSchema({
        tags,
        summary: "Add a holiday or a special-hours day",
        body: CreateDateExceptionRequest,
        response: {
          200: DateException.describe("The id was already created (a retry)"),
          201: DateException,
          409: Problem,
        },
      }),
    },
    async (req, reply) => {
      const { exception, created } = await service.addDateException(req.ctx, req.body);
      return reply.code(created ? 201 : 200).send(exception);
    },
  );

  app.post(
    "/clinic/date-exceptions/:exceptionId/cancel",
    {
      config: { access: setupAccess("owner") },
      schema: guardedSchema({
        tags,
        summary: "Cancel a holiday or special-hours day",
        params: z.object({ exceptionId: Uuid }),
        response: { 200: DateException, 404: Problem, 409: Problem },
      }),
    },
    async (req) => service.cancelDateException(req.ctx, req.params.exceptionId),
  );
};
