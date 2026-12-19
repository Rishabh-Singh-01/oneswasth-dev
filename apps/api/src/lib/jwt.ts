import { Uuid } from "@oneswasth/shared";
import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from "jose";

export type Verifier = { verify(token: string): Promise<{ userId: string }> };

/**
 * Verifies Supabase access tokens (asymmetric only: ES256/RS256) against the project's JWKS.
 * jose caches the key set and refetches on an unknown `kid`. `keys` is injectable for unit tests.
 * Throws on anything wrong: signature, expiry, issuer, audience, algorithm (including `none`),
 * or a missing/invalid `sub`. Callers turn every throw into 401.
 */
export function createVerifier(opts: {
  issuer: string;
  jwksUrl: string;
  keys?: JWTVerifyGetKey;
}): Verifier {
  const keys = opts.keys ?? createRemoteJWKSet(new URL(opts.jwksUrl));
  return {
    async verify(token) {
      const { payload } = await jwtVerify(token, keys, {
        issuer: opts.issuer,
        audience: "authenticated",
        algorithms: ["ES256", "RS256"],
      });
      const sub = Uuid.safeParse(payload.sub);
      if (!sub.success) throw new Error("token has no valid sub");
      return { userId: sub.data };
    },
  };
}

/** GoTrue's issuer and JWKS location for a Supabase project URL. */
export const supabaseAuthUrls = (supabaseUrl: string) => {
  const base = `${supabaseUrl.replace(/\/$/, "")}/auth/v1`;
  return { issuer: base, jwksUrl: `${base}/.well-known/jwks.json` };
};
