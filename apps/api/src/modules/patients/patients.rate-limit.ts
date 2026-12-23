import type { FastifyRequest } from "fastify";

/**
 * For routes called while someone types (SEC-RATE-1). Per verified user (`preHandler` runs after
 * the auth pipeline), because everyone at a clinic shares one address. In memory, per process.
 */
export const asYouTypeLimit = {
  max: 120,
  timeWindow: "1 minute",
  hook: "preHandler",
  keyGenerator: (req: FastifyRequest) => req.auth?.user.id ?? req.ip,
} as const;
