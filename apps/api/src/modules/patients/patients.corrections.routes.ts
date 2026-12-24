import {
  PatientCorrection,
  PatientCorrectionListQuery,
  PatientCorrectionListResponse,
  Problem,
  SuggestCorrectionRequest,
  Uuid,
} from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { guardedSchema, requireRole } from "../../plugins/auth";
import * as service from "./patients.corrections";

const tags = ["patients"];
const COMMANDS = [
  { path: "apply", to: "applied", summary: "Mark a correction as done (the record was updated)" },
  { path: "dismiss", to: "dismissed", summary: "Dismiss a correction" },
] as const;

/** Doctors suggest corrections; reception lists and resolves them. */
export const correctionRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    "/patients/:patientId/corrections",
    {
      config: { access: requireRole("doctor") },
      schema: guardedSchema({
        tags,
        summary: "Suggest a correction to a patient's registration details",
        params: z.object({ patientId: Uuid }),
        body: SuggestCorrectionRequest,
        response: {
          200: PatientCorrection.describe("The id was already created (a retry)"),
          201: PatientCorrection,
          404: Problem,
        },
      }),
    },
    async (req, reply) => {
      const { correction, created } = await service.suggestCorrection(
        req.ctx,
        req.params.patientId,
        req.body,
      );
      return reply.code(created ? 201 : 200).send(correction);
    },
  );

  app.get(
    "/patient-corrections",
    {
      config: { access: requireRole("receptionist") },
      schema: guardedSchema({
        tags,
        summary: "Open correction suggestions, oldest first",
        querystring: PatientCorrectionListQuery,
        response: { 200: PatientCorrectionListResponse },
      }),
    },
    async (req) => service.listOpenCorrections(req.ctx, req.query),
  );

  for (const { path, to, summary } of COMMANDS) {
    app.post(
      `/patient-corrections/:correctionId/${path}`,
      {
        config: { access: requireRole("receptionist") },
        schema: guardedSchema({
          tags,
          summary,
          params: z.object({ correctionId: Uuid }),
          response: { 200: PatientCorrection, 404: Problem, 409: Problem },
        }),
      },
      async (req) => service.resolveCorrection(req.ctx, req.params.correctionId, to),
    );
  }
};
