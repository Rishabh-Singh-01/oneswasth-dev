import { newId } from "@oneswasth/shared";
import { createLocalJWKSet, exportJWK, generateKeyPair, errors as joseErrors, SignJWT } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import {
  createVerifier,
  InvalidTokenError,
  supabaseAuthUrls,
  VerifierUnavailableError,
} from "../../src/lib/jwt";

const ISSUER = "http://127.0.0.1:54321/auth/v1";
type Key = Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];
let priv: Key;
let other: Key;
let verifier: ReturnType<typeof createVerifier>;
const sub = newId();

const sign = (
  key: Key,
  o: { alg?: string; iss?: string; aud?: string; exp?: string; sub?: string | null } = {},
) => {
  const jwt = new SignJWT({}).setProtectedHeader({ alg: o.alg ?? "ES256", kid: "k1" });
  jwt.setIssuer(o.iss ?? ISSUER).setAudience(o.aud ?? "authenticated");
  if (o.sub !== null) {
    jwt.setSubject(o.sub ?? sub);
  }
  return jwt
    .setIssuedAt()
    .setExpirationTime(o.exp ?? "1h")
    .sign(key);
};

beforeAll(async () => {
  const a = await generateKeyPair("ES256");
  const b = await generateKeyPair("ES256");
  priv = a.privateKey;
  other = b.privateKey;
  const jwk = { ...(await exportJWK(a.publicKey)), kid: "k1", alg: "ES256", use: "sig" };
  verifier = createVerifier({
    issuer: ISSUER,
    jwksUrl: `${ISSUER}/.well-known/jwks.json`,
    keys: createLocalJWKSet({ keys: [jwk] }),
  });
});

describe("createVerifier", () => {
  it("accepts a valid token and returns the user id", async () => {
    const before = Math.floor(Date.now() / 1000);
    const result = await verifier.verify(await sign(priv));
    expect(result.userId).toBe(sub);
    expect(result.issuedAt).toBeGreaterThanOrEqual(before - 1);
    expect(result.issuedAt).toBeLessThanOrEqual(before + 5);
  });
  it.each([
    ["expired", () => sign(priv, { exp: "-1m" })],
    ["signed by another key", () => sign(other)],
    ["wrong audience", () => sign(priv, { aud: "anon" })],
    ["wrong issuer", () => sign(priv, { iss: "https://evil.example/auth/v1" })],
    ["no sub", () => sign(priv, { sub: null })],
    ["sub is not a uuid", () => sign(priv, { sub: "admin" })],
    ["garbage", async () => "not.a.jwt"],
    ["empty", async () => ""],
  ])("rejects a token that is %s as an invalid token", async (_, make) => {
    await expect(verifier.verify(await make())).rejects.toBeInstanceOf(InvalidTokenError);
  });
  it("rejects alg none", async () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const token = `${b64({ alg: "none", typ: "JWT", kid: "k1" })}.${b64({
      iss: ISSUER,
      aud: "authenticated",
      sub,
      exp: Math.floor(Date.now() / 1000) + 3600,
    })}.`;
    await expect(verifier.verify(token)).rejects.toBeInstanceOf(InvalidTokenError);
  });
  it("rejects HS256 even when the secret is guessable (no algorithm confusion)", async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256", kid: "k1" })
      .setIssuer(ISSUER)
      .setAudience("authenticated")
      .setSubject(sub)
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("super-secret-jwt-token-with-at-least-32-characters-long"));
    await expect(verifier.verify(token)).rejects.toBeInstanceOf(InvalidTokenError);
  });
});

describe("key set failures", () => {
  const withKeys = (keys: Parameters<typeof createVerifier>[0]["keys"]) =>
    createVerifier({ issuer: ISSUER, jwksUrl: `${ISSUER}/.well-known/jwks.json`, keys });

  it.each([
    ["a JWKS timeout", () => new joseErrors.JWKSTimeout()],
    ["a generic JOSE failure (non-200 JWKS response)", () => new joseErrors.JOSEError("HTTP 500")],
    ["a network error", () => new TypeError("fetch failed")],
    ["an unknown error", () => new Error("boom")],
  ])("%s is the verifier being unavailable, not a bad token", async (_, make) => {
    const verifier = withKeys(async () => {
      throw make();
    });
    await expect(verifier.verify(await sign(priv))).rejects.toBeInstanceOf(
      VerifierUnavailableError,
    );
  });

  it("an unknown kid is the token's fault", async () => {
    const verifier = withKeys(createLocalJWKSet({ keys: [] }));
    await expect(verifier.verify(await sign(priv))).rejects.toBeInstanceOf(InvalidTokenError);
  });
});

describe("supabaseAuthUrls", () => {
  it("derives the issuer and JWKS url, tolerating a trailing slash", () => {
    expect(supabaseAuthUrls("https://p.supabase.co/")).toEqual({
      issuer: "https://p.supabase.co/auth/v1",
      jwksUrl: "https://p.supabase.co/auth/v1/.well-known/jwks.json",
    });
  });
});
