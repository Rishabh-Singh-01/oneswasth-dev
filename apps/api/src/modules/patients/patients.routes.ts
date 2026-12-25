import {
  PatientCountResponse,
  PatientDetail,
  PatientListResponse,
  Problem,
  RecentlySeenResponse,
  SearchPatientsRequest,
  UpdatePatientRequest,
  Uuid,
} from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { guardedSchema, requireRole } from "../../plugins/auth";
import { perUserLimit } from "../../plugins/rate-limit";
import { listRecentlySeen } from "./patients.recent";
import { AS_YOU_TYPE } from "./patients.search";
import * as service from "./patients.service";

const tags = ["patients"];
const params = z.object({ patientId: Uuid });

/** `/v1/patients`: find, read and edit. */
export const patientRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    "/patients/search",
    {
      config: {
        access: requireRole("receptionist", "doctor"),
        rateLimit: perUserLimit(AS_YOU_TYPE),
      },
      schema: guardedSchema({
        tags,
        summary:
          "Search patients by name, mobile or number; newest first, all of them if empty. Similar names are suggested when nobody matches",
        body: SearchPatientsRequest,
        response: { 200: PatientListResponse, 429: Problem },
      }),
    },
    async (req) => service.searchPatients(req.ctx, req.body),
  );

  app.get(
    "/patients/count",
    {
      config: { access: requireRole("receptionist", "doctor") },
      schema: guardedSchema({
        tags,
        summary: "How many patients the clinic has registered",
        response: { 200: PatientCountResponse },
      }),
    },
    async (req) => service.getPatientCount(req.ctx),
  );

  app.get(
    "/patients/recently-seen",
    {
      config: { access: requireRole("doctor") },
      schema: guardedSchema({
        tags,
        summary: "The patients the signed-in doctor saw last, newest first (at most 20)",
        response: { 200: RecentlySeenResponse },
      }),
    },
    async (req) => listRecentlySeen(req.ctx),
  );

  app.get(
    "/patients/:patientId",
    {
      config: { access: requireRole("receptionist", "doctor") },
      schema: guardedSchema({
        tags,
        summary: "A patient's registration details and open correction suggestions",
        params,
        response: { 200: PatientDetail, 404: Problem },
      }),
    },
    async (req) => service.getPatient(req.ctx, req.params.patientId),
  );

  app.patch(
    "/patients/:patientId",
    {
      config: { access: requireRole("receptionist") },
      schema: guardedSchema({
        tags,
        summary: "Edit a patient's registration details",
        params,
        body: UpdatePatientRequest,
        response: { 200: PatientDetail, 404: Problem, 409: Problem },
      }),
    },
    async (req) => service.updatePatient(req.ctx, req.params.patientId, req.body),
  );
};
