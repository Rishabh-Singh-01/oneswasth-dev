import {
  DoctorDetail,
  DoctorListQuery,
  DoctorListResponse,
  Problem,
  UpdateDoctorRequest,
  UpdateDoctorScheduleRequest,
  Uuid,
} from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { guardedSchema, setupAccess } from "../../plugins/auth";
import * as service from "./staff.doctors";

const tags = ["staff"];
const anyStaff = setupAccess("owner", "receptionist", "doctor");
const ownerOnly = setupAccess("owner");
const params = z.object({ doctorId: Uuid });

/** `/v1/doctors*`: doctor profiles and weekly schedules. */
export const doctorRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/doctors",
    {
      config: { access: anyStaff },
      schema: guardedSchema({
        tags,
        summary: "The clinic's doctors, in the order they were added",
        querystring: DoctorListQuery,
        response: { 200: DoctorListResponse },
      }),
    },
    async (req) => service.listDoctors(req.ctx, req.query),
  );

  app.get(
    "/doctors/:doctorId",
    {
      config: { access: anyStaff },
      schema: guardedSchema({
        tags,
        summary: "One doctor's profile and weekly schedule",
        params,
        response: { 200: DoctorDetail, 404: Problem },
      }),
    },
    async (req) => service.getDoctor(req.ctx, req.params.doctorId),
  );

  app.patch(
    "/doctors/:doctorId",
    {
      config: { access: ownerOnly },
      schema: guardedSchema({
        tags,
        summary: "Update a doctor's profile",
        params,
        body: UpdateDoctorRequest,
        response: { 200: DoctorDetail, 404: Problem, 409: Problem },
      }),
    },
    async (req) => service.updateDoctor(req.ctx, req.params.doctorId, req.body),
  );

  app.patch(
    "/doctors/:doctorId/schedule",
    {
      config: { access: ownerOnly },
      schema: guardedSchema({
        tags,
        summary: "Replace a doctor's weekly schedule",
        params,
        body: UpdateDoctorScheduleRequest,
        response: { 200: DoctorDetail, 404: Problem, 409: Problem },
      }),
    },
    async (req) => service.updateDoctorSchedule(req.ctx, req.params.doctorId, req.body),
  );
};
