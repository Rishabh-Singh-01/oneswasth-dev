import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import fp from "fastify-plugin";
import type { ApiEnv } from "../config/env";

const PREFLIGHT_MAX_AGE_SECONDS = 2 * 60 * 60;

export const securityPlugin = fp<{ env: ApiEnv }>(async (app, { env }) => {
  await app.register(helmet);

  // Patient data must not stay on a shared PC's disk after sign-out. Errors and 404s included.
  app.addHook("onRequest", async (_req, reply) => {
    reply.header("cache-control", "no-store");
  });

  // Always anchored, so a pattern written without ^…$ cannot match a suffix such as
  // https://x.pages.dev.evil.com.
  const pattern = env.CORS_ORIGIN_PATTERN ? new RegExp(`^(?:${env.CORS_ORIGIN_PATTERN})$`) : null;
  await app.register(cors, {
    origin: (origin, cb) => {
      // No Origin header = same-origin / server-to-server; CORS doesn't apply.
      if (!origin) {
        return cb(null, true);
      }
      cb(null, env.CORS_ORIGINS.includes(origin) || (pattern?.test(origin) ?? false));
    },
    // @fastify/cors answers a preflight with GET, HEAD, POST unless told otherwise, which makes the
    // browser block every PATCH before it is sent. The API uses exactly these.
    methods: ["GET", "HEAD", "POST", "PATCH"],
    // Browsers ask before every call with a token. Without this they ask again after 5 seconds; two
    // hours is the longest Chrome allows.
    maxAge: PREFLIGHT_MAX_AGE_SECONDS,
    credentials: false, // bearer tokens only: the API never reads cookies
    exposedHeaders: ["x-request-id"],
  });
});
