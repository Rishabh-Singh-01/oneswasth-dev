import {
  CreateDoctorDateExceptionRequest,
  DoctorDateException,
  DoctorDateExceptionListQuery,
  DoctorDateExceptionListResponse,
  Problem,
  Uuid,
} from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { guardedSchema, setupAccess } from "../../plugins/auth";
import * as service from "./staff.exceptions";

const tags = ["staff"];
const params = z.object({ doctorId: Uuid });

/** `/v1/doctors/{doctorId}/date-exceptions*`: a doctor's leave and days with other hours. */
export const doctorExceptionRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/doctors/:doctorId/date-exceptions",
    {
      config: { access: setupAccess("owner", "receptionist", "doctor") },
      schema: guardedSchema({
        tags,
        summary: "A doctor's upcoming leave and special days",
        params,
        querystring: DoctorDateExceptionListQuery,
        response: { 200: DoctorDateExceptionListResponse, 404: Problem },
      }),
    },
    async (req) => service.listDoctorExceptions(req.ctx, req.params.doctorId, req.query),
  );

  app.post(
    "/doctors/:doctorId/date-exceptions",
    {
      config: { access: setupAccess("owner") },
      schema: guardedSchema({
        tags,
        summary: "Add a day of leave or a day with other hours; affected appointments are flagged",
        params,
        body: CreateDoctorDateExceptionRequest,
        response: {
          200: DoctorDateException.describe("The id was already created (a retry)"),
          201: DoctorDateException,
          404: Problem,
          409: Problem,
        },
      }),
    },
    async (req, reply) => {
      const { exception, created } = await service.addDoctorException(
        req.ctx,
        req.params.doctorId,
        req.body,
      );
      return reply.code(created ? 201 : 200).send(exception);
    },
  );

  app.post(
    "/doctors/:doctorId/date-exceptions/:exceptionId/cancel",
    {
      config: { access: setupAccess("owner") },
      schema: guardedSchema({
        tags,
        summary: "Cancel a day of leave or a day with other hours",
        params: params.extend({ exceptionId: Uuid }),
        response: { 200: DoctorDateException, 404: Problem, 409: Problem },
      }),
    },
    async (req) =>
      service.cancelDoctorException(req.ctx, req.params.doctorId, req.params.exceptionId),
  );
};
