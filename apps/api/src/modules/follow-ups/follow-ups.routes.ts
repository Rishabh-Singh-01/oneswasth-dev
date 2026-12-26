import {
  CancelFollowUpRequest,
  CompleteFollowUpRequest,
  CreateFollowUpRequest,
  FollowUp,
  FollowUpCountResponse,
  FollowUpDetail,
  FollowUpListQuery,
  FollowUpListResponse,
  LogCallRequest,
  MyFollowUpsQuery,
  PatientFollowUpListQuery,
  PatientFollowUpListResponse,
  Problem,
  ReopenFollowUpRequest,
  UpdateFollowUpRequest,
  Uuid,
} from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { guardedSchema, requireRole } from "../../plugins/auth";
import {
  cancelFollowUp,
  completeFollowUp,
  createFollowUp,
  logCall,
  reopenFollowUp,
  updateFollowUp,
} from "./follow-ups.commands";
import {
  getFollowUp,
  getFollowUpCount,
  listFollowUps,
  listMyFollowUps,
  listPatientFollowUps,
} from "./follow-ups.lists";

const tags = ["follow-ups"];
const reception = { access: requireRole("receptionist") };
const receptionAndDoctor = { access: requireRole("receptionist", "doctor") };
const params = z.object({ followUpId: Uuid });

export const followUpListRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/follow-ups",
    {
      config: reception,
      schema: guardedSchema({
        tags,
        summary: "The clinic's follow-ups of one tab, with the counts",
        querystring: FollowUpListQuery,
        response: { 200: FollowUpListResponse },
      }),
    },
    async (req) => listFollowUps(req.ctx, req.query),
  );

  app.get(
    "/follow-ups/mine",
    {
      config: { access: requireRole("doctor") },
      schema: guardedSchema({
        tags,
        summary: "Follow-ups assigned to the signed-in doctor",
        querystring: MyFollowUpsQuery,
        response: { 200: FollowUpListResponse, 404: Problem },
      }),
    },
    async (req) => listMyFollowUps(req.ctx, req.query),
  );

  app.get(
    "/follow-ups/count",
    {
      config: receptionAndDoctor,
      schema: guardedSchema({
        tags,
        summary: "How many are due or overdue; for a doctor, their own",
        response: { 200: FollowUpCountResponse, 404: Problem },
      }),
    },
    async (req) => getFollowUpCount(req.ctx),
  );

  app.get(
    "/follow-ups/:followUpId",
    {
      config: receptionAndDoctor,
      schema: guardedSchema({
        tags,
        summary: "A follow-up with its history and phone calls",
        params,
        response: { 200: FollowUpDetail, 404: Problem },
      }),
    },
    async (req) => getFollowUp(req.ctx, req.params.followUpId),
  );

  app.get(
    "/patients/:patientId/follow-ups",
    {
      config: receptionAndDoctor,
      schema: guardedSchema({
        tags,
        summary: "A patient's follow-ups: active ones by due date, then the others",
        params: z.object({ patientId: Uuid }),
        querystring: PatientFollowUpListQuery,
        response: { 200: PatientFollowUpListResponse, 404: Problem },
      }),
    },
    async (req) => listPatientFollowUps(req.ctx, req.params.patientId, req.query),
  );
};

/** Every command on one follow-up answers the same way. */
const command = <B extends z.ZodType>(summary: string, body: B) =>
  guardedSchema({
    tags,
    summary,
    params,
    body,
    response: { 200: FollowUp, 404: Problem, 409: Problem },
  });

export const followUpCommandRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    "/follow-ups",
    {
      config: receptionAndDoctor,
      schema: guardedSchema({
        tags,
        summary: "Create a follow-up; it books no slot",
        body: CreateFollowUpRequest,
        response: {
          200: FollowUp.describe("The id was already created (a retry)"),
          201: FollowUp,
          404: Problem,
          409: Problem.describe("doctor_unavailable"),
        },
      }),
    },
    async (req, reply) => {
      const { followUp, created } = await createFollowUp(req.ctx, req.body);
      return reply.code(created ? 201 : 200).send(followUp);
    },
  );

  app.patch(
    "/follow-ups/:followUpId",
    { config: receptionAndDoctor, schema: command("Edit an active one", UpdateFollowUpRequest) },
    async (req) => updateFollowUp(req.ctx, req.params.followUpId, req.body),
  );

  app.post(
    "/follow-ups/:followUpId/complete",
    { config: receptionAndDoctor, schema: command("Complete by hand", CompleteFollowUpRequest) },
    async (req) => completeFollowUp(req.ctx, req.params.followUpId, req.body),
  );

  app.post(
    "/follow-ups/:followUpId/cancel",
    { config: receptionAndDoctor, schema: command("Cancel a follow-up", CancelFollowUpRequest) },
    async (req) => cancelFollowUp(req.ctx, req.params.followUpId, req.body),
  );

  app.post(
    "/follow-ups/:followUpId/reopen",
    {
      config: receptionAndDoctor,
      schema: command("Undo a completion or cancellation made by hand", ReopenFollowUpRequest),
    },
    async (req) => reopenFollowUp(req.ctx, req.params.followUpId, req.body),
  );

  app.post(
    "/follow-ups/:followUpId/calls",
    { config: reception, schema: command("Log a phone call and its outcome", LogCallRequest) },
    async (req) => logCall(req.ctx, req.params.followUpId, req.body),
  );
};
