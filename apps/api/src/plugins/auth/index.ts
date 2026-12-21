import type { ClinicAccess } from "@oneswasth/shared";
import type { FastifyInstance } from "fastify";
import fp from "fastify-plugin";
import { type AuthContext, loadAuthContext } from "../../db/auth-context";
import type { ClinicCtx } from "../../db/with-clinic-tx";
import type { RouteAccess } from "./access";
import { type AuthDeps, pipeline } from "./pipeline";

export {
  anyRole,
  ownAccount,
  publicAccess,
  type RouteAccess,
  requireRole,
  setupAccess,
} from "./access";
export type { AuthDeps } from "./pipeline";
export { guardedSchema } from "./schema";

export type AuthSummary = {
  user: AuthContext["user"];
  clinic: NonNullable<AuthContext["clinic"]> & { access: ClinicAccess };
  /** The verified bearer token of this request (for GoTrue calls on the user's behalf). Never log it. */
  accessToken: string;
};

declare module "fastify" {
  interface FastifyContextConfig {
    access?: RouteAccess;
  }
  interface FastifyRequest {
    /** Set by the auth pipeline on every non-public route. Never read from the client. */
    ctx: ClinicCtx;
    auth: AuthSummary;
  }
}

/** Paths under /v1 that need no access declaration (spec for tooling; not registered in prod). */
const EXEMPT = new Set(["/v1/openapi.json"]);

export const authPlugin = fp<AuthDeps>(async (app: FastifyInstance, opts) => {
  const deps: Required<AuthDeps> = { loadAuth: loadAuthContext, ...opts };

  app.decorateRequest("ctx");
  app.decorateRequest("auth");

  app.addHook("onRoute", (route) => {
    if (!route.url.startsWith("/v1") || EXEMPT.has(route.url)) {
      return;
    }
    const access = route.config?.access;
    if (!access) {
      const methods = [route.method].flat().join(",");
      throw new Error(`Route ${methods} ${route.url} has no access config`);
    }
    if (access === "public") {
      return;
    }
    const existing = route.onRequest ? [route.onRequest].flat() : [];
    route.onRequest = [...existing, pipeline(access, deps)];
  });
});
