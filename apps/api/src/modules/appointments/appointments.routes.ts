import {
  Appointment,
  AppointmentDayQuery,
  AppointmentDayResponse,
  ArriveAppointmentRequest,
  AttentionListQuery,
  AttentionListResponse,
  CancelAppointmentRequest,
  CorrectAppointmentRequest,
  CreateAppointmentRequest,
  DoctorSlotsQuery,
  DoctorSlotsResponse,
  KeepAppointmentRequest,
  MarkNoShowRequest,
  MyAppointmentsQuery,
  MyAppointmentsResponse,
  Problem,
  UpdateAppointmentRequest,
  Uuid,
} from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { guardedSchema, requireRole } from "../../plugins/auth";
import { confirmArrival } from "./appointments.arrival";
import { bookAppointment, editAppointment, getSlots } from "./appointments.booking";
import { getAppointmentDay, listMyAppointments, listNeedingAttention } from "./appointments.lists";
import {
  cancelAppointment,
  keepAppointment,
  markNoShow,
  restoreAppointment,
} from "./appointments.progress";

const tags = ["appointments"];
const reception = { access: requireRole("receptionist") };
const params = z.object({ appointmentId: Uuid });

/** The lists, and a doctor's free slots. */
export const appointmentListRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/appointments",
    {
      config: reception,
      schema: guardedSchema({
        tags,
        summary: "The appointments of one clinic day, by time",
        querystring: AppointmentDayQuery,
        response: { 200: AppointmentDayResponse },
      }),
    },
    async (req) => getAppointmentDay(req.ctx, req.query),
  );

  app.get(
    "/appointments/attention",
    {
      config: reception,
      schema: guardedSchema({
        tags,
        summary: "Appointments of any day that need a decision, oldest first",
        querystring: AttentionListQuery,
        response: { 200: AttentionListResponse },
      }),
    },
    async (req) => listNeedingAttention(req.ctx, req.query),
  );

  app.get(
    "/appointments/mine",
    {
      config: { access: requireRole("doctor") },
      schema: guardedSchema({
        tags,
        summary: "The signed-in doctor's own appointments",
        querystring: MyAppointmentsQuery,
        response: { 200: MyAppointmentsResponse, 404: Problem },
      }),
    },
    async (req) => listMyAppointments(req.ctx, req.query),
  );

  app.get(
    "/doctors/:doctorId/slots",
    {
      config: reception,
      schema: guardedSchema({
        tags,
        summary: "A doctor's free slots on a day, or why there are none",
        params: z.object({ doctorId: Uuid }),
        querystring: DoctorSlotsQuery,
        response: { 200: DoctorSlotsResponse, 404: Problem },
      }),
    },
    async (req) => getSlots(req.ctx, req.params.doctorId, req.query.date),
  );
};

/** Booking, rescheduling and confirming the arrival. */
export const appointmentBookingRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    "/appointments",
    {
      config: reception,
      schema: guardedSchema({
        tags,
        summary: "Book a free slot; it adds nobody to a queue",
        body: CreateAppointmentRequest,
        response: {
          200: Appointment.describe("The id was already created (a retry)"),
          201: Appointment,
          404: Problem,
          409: Problem.describe("slot_unavailable, doctor_unavailable"),
        },
      }),
    },
    async (req, reply) => {
      const { appointment, created } = await bookAppointment(req.ctx, req.body);
      return reply.code(created ? 201 : 200).send(appointment);
    },
  );

  app.patch(
    "/appointments/:appointmentId",
    {
      config: reception,
      schema: guardedSchema({
        tags,
        summary: "Move a scheduled appointment to another free slot, or change its reason",
        params,
        body: UpdateAppointmentRequest,
        response: { 200: Appointment, 404: Problem, 409: Problem },
      }),
    },
    async (req) => editAppointment(req.ctx, req.params.appointmentId, req.body),
  );

  app.post(
    "/appointments/:appointmentId/arrive",
    {
      config: reception,
      schema: guardedSchema({
        tags,
        summary: "Confirm the patient's arrival: a Registered visit, in no queue yet",
        params,
        body: ArriveAppointmentRequest,
        response: {
          200: Appointment.describe("The visit was already created (a retry)"),
          201: Appointment,
          404: Problem,
          409: Problem.describe("duplicate_active_visit, doctor_unavailable, clinic_day_closed"),
        },
      }),
    },
    async (req, reply) => {
      const { appointment, created } = await confirmArrival(
        req.ctx,
        req.params.appointmentId,
        req.body,
      );
      return reply.code(created ? 201 : 200).send(appointment);
    },
  );
};

/** Every other command on one appointment answers the same way. */
const command = <B extends z.ZodType>(summary: string, body: B) =>
  guardedSchema({
    tags,
    summary,
    params,
    body,
    response: { 200: Appointment, 404: Problem, 409: Problem },
  });

export const appointmentProgressRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    "/appointments/:appointmentId/cancel",
    { config: reception, schema: command("Cancel an appointment", CancelAppointmentRequest) },
    async (req) => cancelAppointment(req.ctx, req.params.appointmentId, req.body),
  );

  app.post(
    "/appointments/:appointmentId/no-show",
    { config: reception, schema: command("The patient did not come", MarkNoShowRequest) },
    async (req) => markNoShow(req.ctx, req.params.appointmentId, req.body),
  );

  app.post(
    "/appointments/:appointmentId/keep",
    {
      config: reception,
      schema: command("Keep a flagged appointment as it is", KeepAppointmentRequest),
    },
    async (req) => keepAppointment(req.ctx, req.params.appointmentId, req.body),
  );

  app.post(
    "/appointments/:appointmentId/correct",
    {
      config: reception,
      schema: command(
        "Undo an arrival, a cancellation or a no-show; the history is kept",
        CorrectAppointmentRequest,
      ),
    },
    async (req) => restoreAppointment(req.ctx, req.params.appointmentId, req.body),
  );
};
