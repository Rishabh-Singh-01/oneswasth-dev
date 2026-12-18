import { newId } from "@oneswasth/shared";
import type { FastifyRequest } from "fastify";
import fp from "fastify-plugin";

const SAFE_ID = /^[A-Za-z0-9._-]{1,128}$/;

/** Reuse a well-formed inbound x-request-id, otherwise mint a UUIDv7. */
export function genReqId(req: Pick<FastifyRequest["raw"], "headers">): string {
  const incoming = req.headers["x-request-id"];
  return typeof incoming === "string" && SAFE_ID.test(incoming) ? incoming : newId();
}

export const requestIdPlugin = fp(async (app) => {
  app.addHook("onSend", async (req, reply) => {
    reply.header("x-request-id", req.id);
  });
});
