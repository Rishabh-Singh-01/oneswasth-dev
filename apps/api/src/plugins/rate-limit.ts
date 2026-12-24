import rateLimit from "@fastify/rate-limit";
import type { FastifyRequest } from "fastify";
import fp from "fastify-plugin";
import { AppError } from "../lib/errors";

/** Requests a minute (SEC-RATE-1). Counters are in memory, per process. */
const PER_ADDRESS = 300;
/** Before auth, on routes with a per-user limit. High, because a whole clinic shares one address. */
const PER_ADDRESS_BEFORE_AUTH = 600;
const WINDOW = "1 minute";

/**
 * A limit per verified user, for expensive routes and routes called while someone types: everyone
 * at a clinic shares one address. It runs after the auth pipeline (`preHandler`) and replaces the
 * global limit, so the plugin below adds a ceiling per address in front of it.
 */
export const perUserLimit = (max: number) => ({
  max,
  timeWindow: WINDOW,
  hook: "preHandler" as const,
  keyGenerator: (req: FastifyRequest) => req.auth?.user.id ?? req.ip,
});

/** Register before `auth`: its `onRoute` hook must put the ceiling in front of the pipeline. */
export const rateLimitPlugin = fp(async (app) => {
  await app.register(rateLimit, { global: true, max: PER_ADDRESS, timeWindow: WINDOW });

  // One counter for all these routes. Not a second route limit, which the package would skip.
  const check = app.createRateLimit({ max: PER_ADDRESS_BEFORE_AUTH, timeWindow: WINDOW });
  app.addHook("onRoute", (route) => {
    const own = route.config?.rateLimit;
    // A limit in any later hook leaves requests that fail auth uncounted.
    if (!own || (own.hook ?? "onRequest") === "onRequest") {
      return;
    }
    const existing = route.onRequest ? [route.onRequest].flat() : [];
    route.onRequest = [
      async (req, reply) => {
        const result = await check(req);
        if (!result.isAllowed && result.isExceeded) {
          reply.header("retry-after", result.ttlInSeconds);
          throw new AppError("rate_limited");
        }
      },
      ...existing,
    ];
  });
});
