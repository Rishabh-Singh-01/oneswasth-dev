import {
  AddToQueueRequest,
  CancelVisitRequest,
  CompleteVisitRequest,
  CorrectVisitRequest,
  CreateVisitRequest,
  MoveVisitRequest,
  Problem,
  QueueVisit,
  ReassignVisitRequest,
  StartConsultingRequest,
  Uuid,
} from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { guardedSchema, requireRole } from "../../plugins/auth";
import { correctVisit } from "./queue.corrections";
import { moveVisit, reassignVisit } from "./queue.order";
import { cancelVisit, completeVisit, startConsulting } from "./queue.progress";
import { addToQueue, createVisit } from "./queue.visits";

const tags = ["visits"];
const reception = { access: requireRole("receptionist") };
const receptionAndDoctor = { access: requireRole("receptionist", "doctor") };

/** Every command on one visit answers the same way. */
const command = <B extends z.ZodType>(summary: string, body: B) =>
  guardedSchema({
    tags,
    summary,
    params: z.object({ visitId: Uuid }),
    body,
    response: { 200: QueueVisit, 404: Problem, 409: Problem },
  });

/** `/v1/visits`: create a visit and place it in a queue. */
export const visitRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    "/visits",
    {
      config: reception,
      schema: guardedSchema({
        tags,
        summary: "Record a patient's arrival and, normally, add them to a doctor's queue",
        body: CreateVisitRequest,
        response: {
          200: QueueVisit.describe("The id was already created (a retry)"),
          201: QueueVisit,
          404: Problem,
          409: Problem.describe("duplicate_active_visit, doctor_unavailable, clinic_day_closed"),
        },
      }),
    },
    async (req, reply) => {
      const { visit, created } = await createVisit(req.ctx, req.body);
      return reply.code(created ? 201 : 200).send(visit);
    },
  );

  app.post(
    "/visits/:visitId/add-to-queue",
    {
      config: reception,
      schema: command("Add an arrived patient to a doctor's queue", AddToQueueRequest),
    },
    async (req) => addToQueue(req.ctx, req.params.visitId, req.body),
  );

  app.post(
    "/visits/:visitId/move",
    { config: reception, schema: command("Move a waiting visit one place", MoveVisitRequest) },
    async (req) => moveVisit(req.ctx, req.params.visitId, req.body),
  );

  app.post(
    "/visits/:visitId/reassign",
    {
      config: reception,
      schema: command("Move a waiting visit to another doctor's queue", ReassignVisitRequest),
    },
    async (req) => reassignVisit(req.ctx, req.params.visitId, req.body),
  );
};

/** `/v1/visits/{visitId}/…`: the consultation, cancelling, and fixing mistakes. */
export const visitProgressRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    "/visits/:visitId/start-consulting",
    {
      config: receptionAndDoctor,
      schema: command(
        "Start a consultation; the doctor's current one is completed",
        StartConsultingRequest,
      ),
    },
    async (req) => startConsulting(req.ctx, req.params.visitId, req.body),
  );

  app.post(
    "/visits/:visitId/complete",
    {
      config: receptionAndDoctor,
      schema: command("Complete a consultation", CompleteVisitRequest),
    },
    async (req) => completeVisit(req.ctx, req.params.visitId, req.body),
  );

  app.post(
    "/visits/:visitId/cancel",
    { config: reception, schema: command("Cancel a visit before it starts", CancelVisitRequest) },
    async (req) => cancelVisit(req.ctx, req.params.visitId, req.body),
  );

  app.post(
    "/visits/:visitId/correct",
    {
      config: reception,
      schema: command("Fix a status set by mistake; the history is kept", CorrectVisitRequest),
    },
    async (req) => correctVisit(req.ctx, req.params.visitId, req.body),
  );
};
