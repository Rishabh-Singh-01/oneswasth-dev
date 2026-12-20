import { Uuid } from "@oneswasth/shared";
import { createRemoteJWKSet, errors, type JWTVerifyGetKey, jwtVerify } from "jose";

/** `issuedAt` is the token's `iat`, in whole seconds since the epoch. */
export type Verifier = { verify(token: string): Promise<{ userId: string; issuedAt: number }> };

/** The token itself is bad (signature, expiry, claims, algorithm, unknown key). The caller is 401. */
export class InvalidTokenError extends Error {
  constructor(cause: unknown) {
    super("invalid access token", { cause });
    this.name = "InvalidTokenError";
  }
}

/**
 * We could not decide (the JWKS fetch timed out or failed, or something unexpected broke). The
 * request is still denied, but as 503: a Supabase blip must not look like a bad token, because
 * the SPA signs the user out on 401.
 */
export class VerifierUnavailableError extends Error {
  constructor(cause: unknown) {
    super("access token could not be verified", { cause });
    this.name = "VerifierUnavailableError";
  }
}

/** Failures that are the token's fault. Everything else (network, JWKS, unknown) is "unavailable". */
const TOKEN_FAULTS = [
  errors.JWTExpired,
  errors.JWTClaimValidationFailed,
  errors.JWSSignatureVerificationFailed,
  errors.JWSInvalid,
  errors.JWTInvalid,
  errors.JWEInvalid,
  errors.JWEDecryptionFailed,
  errors.JOSEAlgNotAllowed,
  errors.JWKSNoMatchingKey,
];

/**
 * Verifies Supabase access tokens (asymmetric only: ES256/RS256) against the project's JWKS.
 * jose caches the key set and refetches on an unknown `kid`. `keys` is injectable for unit tests.
 * Throws `InvalidTokenError` for anything wrong with the token (signature, expiry, issuer,
 * audience, algorithm including `none`, a missing/invalid `sub` or `iat`) and `VerifierUnavailableError`
 * for everything else. Unknown errors are "unavailable": the request is denied either way.
 */
export function createVerifier(opts: {
  issuer: string;
  jwksUrl: string;
  keys?: JWTVerifyGetKey;
}): Verifier {
  const keys = opts.keys ?? createRemoteJWKSet(new URL(opts.jwksUrl));
  return {
    async verify(token) {
      let payload: Awaited<ReturnType<typeof jwtVerify>>["payload"];
      try {
        ({ payload } = await jwtVerify(token, keys, {
          issuer: opts.issuer,
          audience: "authenticated",
          algorithms: ["ES256", "RS256"],
        }));
      } catch (err) {
        if (TOKEN_FAULTS.some((fault) => err instanceof fault)) {
          throw new InvalidTokenError(err);
        }
        throw new VerifierUnavailableError(err);
      }
      const sub = Uuid.safeParse(payload.sub);
      if (!sub.success) {
        throw new InvalidTokenError("token has no valid sub");
      }
      if (typeof payload.iat !== "number") {
        throw new InvalidTokenError("token has no iat");
      }
      return { userId: sub.data, issuedAt: payload.iat };
    },
  };
}

/** GoTrue's issuer and JWKS location for a Supabase project URL. */
export const supabaseAuthUrls = (supabaseUrl: string) => {
  const base = `${supabaseUrl.replace(/\/$/, "")}/auth/v1`;
  return { issuer: base, jwksUrl: `${base}/.well-known/jwks.json` };
};
