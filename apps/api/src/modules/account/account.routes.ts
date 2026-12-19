import { ChangePasswordRequest, MeResponse, Problem, UpdateMeRequest } from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { bearerSecurity, bearerToken } from "../../plugins/auth";
import {
  type AccountAuth,
  changePasswordInAuth,
  markPasswordChanged,
  toMeResponse,
  updateLanguage,
} from "./account.service";

const tags = ["account"];
const security = bearerSecurity;

/** Own-account routes: usable while the password must be changed and while the clinic is inactive. */
const ownAccount = {
  roles: "any",
  allowPasswordChangeRequired: true,
  allowInactiveClinic: true,
} as const;

export const accountRoutes =
  (deps: { auth: AccountAuth }): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      "/me",
      {
        config: { access: ownAccount },
        schema: {
          tags,
          security,
          summary: "The signed-in user, their roles and their clinic's access state",
          response: { 200: MeResponse, 401: Problem, 403: Problem },
        },
      },
      async (req) => toMeResponse(req.auth, req.ctx.roles),
    );

    app.patch(
      "/me",
      {
        config: { access: { roles: "any" } },
        schema: {
          tags,
          security,
          summary: "Update the signed-in user's own preferences",
          body: UpdateMeRequest,
          response: { 200: MeResponse, 400: Problem, 401: Problem, 403: Problem },
        },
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
        schema: {
          tags,
          security,
          summary: "Change the signed-in user's password",
          body: ChangePasswordRequest,
          response: {
            204: z.null().describe("Password changed; other sessions are signed out"),
            400: Problem,
            401: Problem,
            403: Problem,
            422: Problem,
            429: Problem,
          },
        },
      },
      async (req, reply) => {
        const accessToken = bearerToken(req.headers.authorization);
        if (!accessToken) throw new Error("unreachable: the pipeline requires a bearer token");
        await changePasswordInAuth(deps.auth, {
          mobileE164: req.auth.user.mobileE164,
          accessToken,
          body: req.body,
          log: req.log,
        });
        await markPasswordChanged(req.ctx, req.auth);
        return reply.code(204).send(null);
      },
    );
  };
