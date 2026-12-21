import { type ClinicAccess, clinicAccessOf, hasAnyRole, type Role } from "@oneswasth/shared";
import type { FastifyRequest, onRequestAsyncHookHandler } from "fastify";
import type { AuthContext } from "../../db/auth-context";
import { AppError } from "../../lib/errors";
import { InvalidTokenError, type Verifier } from "../../lib/jwt";
import type { RouteAccess } from "./access";

export type AuthDeps = {
  verifier: Verifier;
  /** Injectable for unit tests. */
  loadAuth?: (userId: string) => Promise<AuthContext | null>;
};

const TOKEN_CLOCK_SKEW_SECONDS = 5;

const unauthorized = () => new AppError("unauthorized");
const forbidden = () => new AppError("forbidden");

/** The token from an `Authorization: Bearer <token>` header, or null. */
const bearerToken = (header: string | undefined): string | null => {
  const m = /^Bearer ([^\s]+)$/i.exec(header ?? "");
  return m?.[1] ?? null;
};

/** Step 1: a verified token, or 401 (bad token) / 503 (could not decide). */
async function authenticate(
  req: FastifyRequest,
  verifier: Verifier,
): Promise<{ token: string; verified: { userId: string; issuedAt: number } }> {
  const token = bearerToken(req.headers.authorization);
  if (!token) {
    throw unauthorized();
  }
  try {
    return { token, verified: await verifier.verify(token) };
  } catch (err) {
    if (err instanceof InvalidTokenError) {
      throw unauthorized();
    }
    // Could not decide (JWKS outage, ...): deny as 503, never 401, so clients don't sign out.
    req.log.error({ err }, "access token could not be verified");
    throw new AppError("service_unavailable");
  }
}

/**
 * Step 3: an inactive or suspended clinic blocks the route unless it is an own-account route, or a
 * setup route and the clinic is merely inactive (never suspended) and the caller holds a role in
 * `allowInactiveFor`.
 */
function assertClinicOpen(
  state: ClinicAccess,
  access: Exclude<RouteAccess, "public">,
  roles: readonly Role[],
): void {
  if (state === "active" || access.allowInactiveClinic) {
    return;
  }
  const setupOpen =
    state === "inactive" &&
    access.allowInactiveFor !== undefined &&
    hasAnyRole(roles, access.allowInactiveFor);
  if (!setupOpen) {
    throw new AppError("clinic_inactive");
  }
}

/**
 * The request pipeline (frozen order, ADR §2):
 * authenticate -> membership -> subscription/suspension -> context -> role.
 * Runs as a route-level onRequest hook on every non-public /v1 route. Nothing in the request
 * (header, query, body) can choose the clinic: it always comes from the membership row.
 */
export function pipeline(access: Exclude<RouteAccess, "public">, deps: Required<AuthDeps>) {
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: GEN-FN-1 — the frozen pipeline order (ADR §2) is deliberately one linear function
  const handler: onRequestAsyncHookHandler = async (req: FastifyRequest) => {
    // 1. Authenticate
    const { token, verified } = await authenticate(req, deps.verifier);

    // 2. Membership (checked on every request, so a deactivated user is blocked despite a valid JWT)
    const auth = await deps.loadAuth(verified.userId);
    if (!auth) {
      throw forbidden();
    }

    // 1b. Revocation: a password change or reset invalidates access tokens issued before it
    // (GoTrue's logout only revokes refresh tokens). The leeway absorbs clock skew between GoTrue
    // and the database, so a token minted right after the change is never refused; a token from
    // the last few seconds before it survives (accepted, see ADR §2).
    const { tokensValidAfter } = auth.user;
    if (
      tokensValidAfter &&
      verified.issuedAt + TOKEN_CLOCK_SKEW_SECONDS < Math.floor(tokensValidAfter.getTime() / 1000)
    ) {
      throw unauthorized();
    }
    if (auth.user.status === "deactivated") {
      throw new AppError("account_deactivated");
    }
    if (!auth.clinic || auth.roles.length === 0) {
      throw forbidden();
    }
    if (auth.user.mustChangePassword && !access.allowPasswordChangeRequired) {
      throw new AppError("password_change_required");
    }

    // 3. Subscription / suspension
    const clinicState = clinicAccessOf(auth.clinic);
    assertClinicOpen(clinicState, access, auth.roles);

    // 4. Context
    req.ctx = {
      clinicId: auth.clinic.id,
      userId: auth.user.id,
      roles: auth.roles,
      actorKind: "user",
      requestId: req.id,
    };
    req.auth = {
      user: auth.user,
      clinic: { ...auth.clinic, access: clinicState },
      accessToken: token,
    };
    req.log = req.log.child({ userId: auth.user.id, clinicId: auth.clinic.id }); // IDs only, no PHI

    // 5. Role
    if (access.roles !== "any" && !hasAnyRole(auth.roles, access.roles)) {
      throw forbidden();
    }
  };
  return handler;
}
