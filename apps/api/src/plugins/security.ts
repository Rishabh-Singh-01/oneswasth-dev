import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import fp from "fastify-plugin";
import type { ApiEnv } from "../config/env";

export const securityPlugin = fp<{ env: ApiEnv }>(async (app, { env }) => {
  await app.register(helmet);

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
    credentials: false, // bearer tokens only: the API never reads cookies
    exposedHeaders: ["x-request-id"],
  });

  // Global default; tighten per route later via `config: { rateLimit: {...} }`.
  await app.register(rateLimit, { global: true, max: 300, timeWindow: "1 minute" });
});
