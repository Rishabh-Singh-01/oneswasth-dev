import { ChangePasswordRequest, MeResponse, Problem, UpdateMeRequest } from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { anyRole, guardedSchema, ownAccount } from "../../plugins/auth";
import {
  type AccountAuth,
  changePasswordInAuth,
  markPasswordChanged,
  toMeResponse,
  updateLanguage,
} from "./account.service";

const tags = ["account"];

export const accountRoutes =
  (deps: { auth: AccountAuth }): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      "/me",
      {
        config: { access: ownAccount },
        schema: guardedSchema({
          tags,
          summary: "The signed-in user, their roles and their clinic's access state",
          response: { 200: MeResponse },
        }),
      },
      async (req) => toMeResponse(req.auth, req.ctx.roles),
    );

    app.patch(
      "/me",
      {
        config: { access: anyRole },
        schema: guardedSchema({
          tags,
          summary: "Update the signed-in user's own preferences",
          body: UpdateMeRequest,
          response: { 200: MeResponse },
        }),
      },
      async (req) => updateLanguage(req.ctx, req.auth, req.body.preferredLanguage),
    );

    app.post(
      "/me/password",
      {
        config: {
          access: ownAccount,
          // Per user, after the auth pipeline has run (`preHandler`), so the key is the verified
          // user and not the IP. Requests that fail body validation never reach it. The window
          // is in-memory per process: moving to several API instances needs a shared store.
          rateLimit: {
            max: 5,
            timeWindow: "1 minute",
            hook: "preHandler",
            keyGenerator: (req) => req.auth?.user.id ?? req.ip,
          },
        },
        schema: guardedSchema({
          tags,
          summary: "Change the signed-in user's password",
          body: ChangePasswordRequest,
          response: {
            204: z.null().describe("Password changed; other sessions are signed out"),
            422: Problem,
            429: Problem,
          },
        }),
      },
      async (req, reply) => {
        await changePasswordInAuth(deps.auth, {
          mobileE164: req.auth.user.mobileE164,
          accessToken: req.auth.accessToken,
          body: req.body,
          log: req.log,
        });
        await markPasswordChanged(req.ctx, req.auth);
        return reply.code(204).send(null);
      },
    );
  };
