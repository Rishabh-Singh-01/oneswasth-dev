import {
  ClinicDayClosure,
  CloseClinicDayRequest,
  DoctorAvailability,
  DoctorAvailabilityListResponse,
  MyQueueResponse,
  Problem,
  QueueBoard,
  ReopenClinicDayRequest,
  SetAvailabilityRequest,
  Uuid,
} from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { anyRole, guardedSchema, requireRole } from "../../plugins/auth";
import { listAvailability, setAvailability } from "./queue.availability";
import { getBoard, getMyQueue } from "./queue.board";
import { closeDay, reopenDay } from "./queue.day";

const tags = ["queue"];

/** The queue screens and live availability. */
export const queueRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/queues/today",
    {
      config: { access: requireRole("receptionist") },
      schema: guardedSchema({
        tags,
        summary: "Every doctor's queue today, arrivals, and visits left open on earlier days",
        response: { 200: QueueBoard },
      }),
    },
    async (req) => getBoard(req.ctx),
  );

  app.get(
    "/queues/mine",
    {
      config: { access: requireRole("doctor") },
      schema: guardedSchema({
        tags,
        summary: "The signed-in doctor's own queue today",
        response: { 200: MyQueueResponse },
      }),
    },
    async (req) => getMyQueue(req.ctx),
  );

  app.get(
    "/doctor-availability",
    {
      config: { access: anyRole },
      schema: guardedSchema({
        tags,
        summary: "The live availability of every active doctor, today",
        response: { 200: DoctorAvailabilityListResponse },
      }),
    },
    async (req) => listAvailability(req.ctx),
  );

  app.post(
    "/doctors/:doctorId/availability",
    {
      config: { access: requireRole("receptionist", "doctor") },
      schema: guardedSchema({
        tags,
        summary: "Set a doctor's live availability for today (a doctor: only their own)",
        params: z.object({ doctorId: Uuid }),
        body: SetAvailabilityRequest,
        response: { 200: DoctorAvailability, 404: Problem, 409: Problem },
      }),
    },
    async (req) => setAvailability(req.ctx, req.params.doctorId, req.body),
  );
};

/** Closing the clinic day, and opening it again. */
export const clinicDayRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    "/clinic-day/close",
    {
      config: { access: requireRole("receptionist") },
      schema: guardedSchema({
        tags,
        summary: "Close today. Open visits are noted, never blocked",
        body: CloseClinicDayRequest,
        response: {
          200: ClinicDayClosure.describe("The id was already created (a retry)"),
          201: ClinicDayClosure,
          409: Problem,
        },
      }),
    },
    async (req, reply) => {
      const { closure, created } = await closeDay(req.ctx, req.body);
      return reply.code(created ? 201 : 200).send(closure);
    },
  );

  app.post(
    "/clinic-day/reopen",
    {
      config: { access: requireRole("receptionist") },
      schema: guardedSchema({
        tags,
        summary: "Open today again, so patients can be added",
        body: ReopenClinicDayRequest,
        response: { 200: ClinicDayClosure, 409: Problem },
      }),
    },
    async (req) => reopenDay(req.ctx, req.body.closureId),
  );
};
