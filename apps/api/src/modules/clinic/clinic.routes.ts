import {
  ClinicResponse,
  Problem,
  SetupResponse,
  UpdateClinicRequest,
  UpdateClinicSettingsRequest,
} from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { guardedSchema, setupAccess } from "../../plugins/auth";
import * as service from "./clinic.service";

const tags = ["clinic"];
const anyStaff = setupAccess("owner", "receptionist", "doctor");
const ownerOnly = setupAccess("owner");

/** `/v1/clinic*`: the clinic's own profile, settings and setup checklist. */
export const clinicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/clinic",
    {
      config: { access: anyStaff },
      schema: guardedSchema({
        tags,
        summary: "The clinic's profile, settings and setup status",
        response: { 200: ClinicResponse },
      }),
    },
    async (req) => service.getClinic(req.ctx),
  );

  app.patch(
    "/clinic",
    {
      config: { access: ownerOnly },
      schema: guardedSchema({
        tags,
        summary: "Update the clinic profile",
        body: UpdateClinicRequest,
        response: { 200: ClinicResponse, 409: Problem },
      }),
    },
    async (req) => service.updateClinicProfile(req.ctx, req.body),
  );

  app.patch(
    "/clinic/settings",
    {
      config: { access: ownerOnly },
      schema: guardedSchema({
        tags,
        summary: "Update contact and communication settings",
        body: UpdateClinicSettingsRequest,
        response: { 200: ClinicResponse, 409: Problem },
      }),
    },
    async (req) => service.updateClinicSettings(req.ctx, req.body),
  );

  app.get(
    "/clinic/setup",
    {
      config: { access: ownerOnly },
      schema: guardedSchema({
        tags,
        summary: "The setup checklist and the clinic's setup status",
        response: { 200: SetupResponse },
      }),
    },
    async (req) => service.getSetup(req.ctx),
  );
};
