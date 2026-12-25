import rateLimit from "@fastify/rate-limit";
import type { FastifyReply, FastifyRequest, RouteOptions } from "fastify";
import fp from "fastify-plugin";
import { AppError } from "../lib/errors";

/** Requests a minute (SEC-RATE-1). Counters are in memory, per process. */
const PER_USER = 300;
/** Public routes, where nobody is known yet. */
const PER_ADDRESS = 300;
/** Before auth, on every signed-in route. High, because a whole clinic shares one address. */
const PER_ADDRESS_BEFORE_AUTH = 1200;
const WINDOW = "1 minute";

const userOf = (req: FastifyRequest) => req.auth?.user.id ?? req.ip;

/**
 * A limit of its own for an expensive route or one called while someone types. It is counted per
 * verified user, after the auth pipeline (`preHandler`), and replaces the default limit.
 */
export const perUserLimit = (max: number) => ({
  max,
  timeWindow: WINDOW,
  hook: "preHandler" as const,
  keyGenerator: userOf,
});

const isSignedIn = (route: RouteOptions) => {
  const access = route.config?.access;
  return access !== undefined && access !== "public";
};

/**
 * Every route is limited: a signed-in one per user, behind a ceiling per address that also counts
 * requests which fail auth; any other one per address. Register before `auth`: the ceiling must
 * come in front of the pipeline.
 */
export const rateLimitPlugin = fp(async (app) => {
  // Not `global`: the package would count the default per address or per route, not per user.
  await app.register(rateLimit, { global: false });

  /** A hook with one counter for all the routes it is put on. */
  const limiter = (max: number, keyGenerator?: (req: FastifyRequest) => string) => {
    const check = app.createRateLimit({
      max,
      timeWindow: WINDOW,
      ...(keyGenerator ? { keyGenerator } : {}),
    });
    return async (req: FastifyRequest, reply: FastifyReply) => {
      const result = await check(req);
      if (!result.isAllowed && result.isExceeded) {
        reply.header("retry-after", result.ttlInSeconds);
        throw new AppError("rate_limited");
      }
    };
  };
  const perAddress = limiter(PER_ADDRESS);
  const ceiling = limiter(PER_ADDRESS_BEFORE_AUTH);
  const perUser = limiter(PER_USER, userOf);

  app.addHook("onRoute", (route) => {
    const hasOwn = Boolean(route.config?.rateLimit);
    if (isSignedIn(route)) {
      route.onRequest = [ceiling, ...[route.onRequest ?? []].flat()];
      if (!hasOwn) {
        route.preHandler = [perUser, ...[route.preHandler ?? []].flat()];
      }
    } else if (!hasOwn) {
      route.onRequest = [perAddress, ...[route.onRequest ?? []].flat()];
    }
  });
});
