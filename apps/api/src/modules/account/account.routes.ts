import { ChangePasswordRequest, MeResponse, Problem, UpdateMeRequest } from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { guardedSchema, ownAccount } from "../../plugins/auth";
import {
  type AccountAuth,
  changePasswordInAuth,
  markPasswordChanged,
  toMeResponse,
  updateMe,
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
        // Open like the other own-account routes because the first-login and inactive screens
        // offer the language switcher; the service keeps name and email behind both gates.
        config: { access: ownAccount },
        schema: guardedSchema({
          tags,
          summary: "Update the signed-in user's own language, name and email",
          body: UpdateMeRequest,
          response: { 200: MeResponse },
        }),
      },
      async (req) => updateMe(req.ctx, req.auth, req.body),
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
          accessToken: req.auth.accessToken,
          body: req.body,
        });
        await markPasswordChanged(req.ctx, req.auth);
        return reply.code(204).send(null);
      },
    );
  };
