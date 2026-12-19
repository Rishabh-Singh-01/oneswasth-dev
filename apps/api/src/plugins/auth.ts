import { type ClinicAccess, hasAnyRole, type Role } from "@oneswasth/shared";
import type { FastifyInstance, FastifyRequest, onRequestAsyncHookHandler } from "fastify";
import fp from "fastify-plugin";
import { type AuthContext, loadAuthContext } from "../db/auth-context";
import type { ClinicCtx } from "../db/with-clinic-tx";
import { AppError } from "../lib/errors";
import type { Verifier } from "../lib/jwt";

/**
 * Every `/v1` route declares its access in `config.access`; boot fails otherwise, so a route can
 * never be left unprotected by accident. Use the helpers below.
 */
export type RouteAccess =
  | "public"
  | {
      roles: readonly Role[] | "any";
      /** Own-account routes that must work while `must_change_password` is set. */
      allowPasswordChangeRequired?: boolean;
      /** Own-account routes that must work for an inactive or suspended clinic. */
      allowInactiveClinic?: boolean;
    };

export const publicAccess = "public" as const;
export const anyRole = { roles: "any" } as const satisfies RouteAccess;
/** Caller must hold at least one of the roles. */
export const requireRole = (...roles: Role[]) => ({ roles }) as const satisfies RouteAccess;

export type AuthSummary = {
  user: AuthContext["user"];
  clinic: NonNullable<AuthContext["clinic"]> & { access: ClinicAccess };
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

const unauthorized = () => new AppError("unauthorized", 401);
const forbidden = () => new AppError("forbidden", 403);

/** The token from an `Authorization: Bearer <token>` header, or null. */
export const bearerToken = (header: string | undefined): string | null => {
  const m = /^Bearer ([^\s]+)$/i.exec(header ?? "");
  return m?.[1] ?? null;
};

/** OpenAPI `security` entry for routes behind the pipeline. */
export const bearerSecurity = [{ bearerAuth: [] }];

const clinicAccess = (c: NonNullable<AuthContext["clinic"]>): ClinicAccess =>
  c.suspendedAt ? "suspended" : c.subscriptionStatus === "active" ? "active" : "inactive";

export type AuthDeps = {
  verifier: Verifier;
  /** Injectable for unit tests. */
  loadAuth?: (userId: string) => Promise<AuthContext | null>;
};

/**
 * The request pipeline (frozen order, ADR §2):
 * authenticate -> membership -> subscription/suspension -> context -> role.
 * Runs as a route-level onRequest hook on every non-public /v1 route. Nothing in the request
 * (header, query, body) can choose the clinic: it always comes from the membership row.
 */
function pipeline(access: Exclude<RouteAccess, "public">, deps: Required<AuthDeps>) {
  const handler: onRequestAsyncHookHandler = async (req: FastifyRequest) => {
    // 1. Authenticate
    const token = bearerToken(req.headers.authorization);
    if (!token) throw unauthorized();
    let userId: string;
    try {
      userId = (await deps.verifier.verify(token)).userId;
    } catch {
      throw unauthorized();
    }

    // 2. Membership (checked on every request, so a deactivated user is blocked despite a valid JWT)
    const auth = await deps.loadAuth(userId);
    if (!auth) throw forbidden();
    if (auth.user.status === "deactivated") throw new AppError("account_deactivated", 403);
    if (!auth.clinic || auth.roles.length === 0) throw forbidden();
    if (auth.user.mustChangePassword && !access.allowPasswordChangeRequired) {
      throw new AppError("password_change_required", 403);
    }

    // 3. Subscription / suspension
    const clinicState = clinicAccess(auth.clinic);
    if (clinicState !== "active" && !access.allowInactiveClinic) {
      throw new AppError("clinic_inactive", 403);
    }

    // 4. Context
    req.ctx = {
      clinicId: auth.clinic.id,
      userId: auth.user.id,
      roles: auth.roles,
      actorKind: "user",
      requestId: req.id,
    };
    req.auth = { user: auth.user, clinic: { ...auth.clinic, access: clinicState } };
    req.log = req.log.child({ userId: auth.user.id, clinicId: auth.clinic.id }); // IDs only, no PHI

    // 5. Role
    if (access.roles !== "any" && !hasAnyRole(auth.roles, access.roles)) throw forbidden();
  };
  return handler;
}

export const authPlugin = fp<AuthDeps>(async (app: FastifyInstance, opts) => {
  const deps: Required<AuthDeps> = { loadAuth: loadAuthContext, ...opts };

  app.decorateRequest("ctx");
  app.decorateRequest("auth");

  app.addHook("onRoute", (route) => {
    if (!route.url.startsWith("/v1") || EXEMPT.has(route.url)) return;
    const access = route.config?.access;
    if (!access) {
      const methods = [route.method].flat().join(",");
      throw new Error(`Route ${methods} ${route.url} has no access config`);
    }
    if (access === "public") return;
    const existing = route.onRequest ? [route.onRequest].flat() : [];
    route.onRequest = [...existing, pipeline(access, deps)];
  });
});
