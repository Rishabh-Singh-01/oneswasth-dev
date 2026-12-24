import {
  CreatePatientRequest,
  FindDuplicatesRequest,
  FindDuplicatesResponse,
  PatientDetail,
  Problem,
} from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { guardedSchema, requireRole } from "../../plugins/auth";
import { perUserLimit } from "../../plugins/rate-limit";
import { findDuplicates } from "./patients.duplicates";
import { registerPatient } from "./patients.registration";
import { AS_YOU_TYPE } from "./patients.search";

const tags = ["patients"];

/** Registration: the live duplicate check, then the create that enforces it. */
export const registrationRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    "/patients/find-duplicates",
    {
      config: { access: requireRole("receptionist"), rateLimit: perUserLimit(AS_YOU_TYPE) },
      schema: guardedSchema({
        tags,
        summary: "Existing patients who may be the person being registered (at most 5)",
        body: FindDuplicatesRequest,
        response: { 200: FindDuplicatesResponse, 429: Problem },
      }),
    },
    async (req) => findDuplicates(req.ctx, req.body),
  );

  app.post(
    "/patients",
    {
      config: { access: requireRole("receptionist") },
      schema: guardedSchema({
        tags,
        summary: "Register a patient",
        body: CreatePatientRequest,
        response: {
          200: PatientDetail.describe("The id was already created (a retry)"),
          201: PatientDetail,
          409: Problem.describe("possible_duplicate: a match was not in acknowledgedDuplicateIds"),
        },
      }),
    },
    async (req, reply) => {
      const { patient, created } = await registerPatient(req.ctx, req.body);
      return reply.code(created ? 201 : 200).send(patient);
    },
  );
};
