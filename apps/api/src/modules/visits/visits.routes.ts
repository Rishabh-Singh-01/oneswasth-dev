import {
  AddNoteRequest,
  ConsultationNote,
  PatientVisitListQuery,
  PatientVisitListResponse,
  Problem,
  Uuid,
  VisitDetail,
} from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { guardedSchema, requireRole } from "../../plugins/auth";
import { addNote } from "./visits.notes";
import { getVisit, listPatientVisits } from "./visits.service";

const tags = ["visits"];
const visitParams = z.object({ visitId: Uuid });

/** One visit and its notes, and all visits of a patient. */
export const visitDetailRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/visits/:visitId",
    {
      config: { access: requireRole("receptionist", "doctor") },
      schema: guardedSchema({
        tags,
        summary: "A visit with its consultation notes",
        params: visitParams,
        response: { 200: VisitDetail, 404: Problem },
      }),
    },
    async (req) => getVisit(req.ctx, req.params.visitId),
  );

  app.post(
    "/visits/:visitId/notes",
    {
      config: { access: requireRole("doctor") },
      schema: guardedSchema({
        tags,
        summary: "Add a note to the caller's own visit; after the first, each one is an amendment",
        params: visitParams,
        body: AddNoteRequest,
        response: {
          200: ConsultationNote.describe("The id was already created (a retry)"),
          201: ConsultationNote,
          404: Problem,
          409: Problem.describe(
            "invalid_transition: the consultation has not started, or the visit was cancelled",
          ),
        },
      }),
    },
    async (req, reply) => {
      const { note, created } = await addNote(req.ctx, req.params.visitId, req.body);
      return reply.code(created ? 201 : 200).send(note);
    },
  );

  app.get(
    "/patients/:patientId/visits",
    {
      config: { access: requireRole("receptionist", "doctor") },
      schema: guardedSchema({
        tags,
        summary:
          "A patient's visits, newest first. Reasons and note previews are sent to doctors only",
        params: z.object({ patientId: Uuid }),
        querystring: PatientVisitListQuery,
        response: { 200: PatientVisitListResponse, 404: Problem },
      }),
    },
    async (req) => listPatientVisits(req.ctx, req.params.patientId, req.query),
  );
};
