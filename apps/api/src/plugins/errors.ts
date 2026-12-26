import type { Problem, ProblemCode } from "@oneswasth/shared";
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import fp from "fastify-plugin";
import { hasZodFastifySchemaValidationErrors } from "fastify-type-provider-zod";
import { isDbUnavailable } from "../lib/db-errors";
import { AppError, PROBLEMS } from "../lib/errors";
import { isAuthUnavailable } from "../lib/supabase-auth";
import { isStorageUnavailable } from "../lib/supabase-storage";

function problem(
  req: FastifyRequest,
  code: ProblemCode,
  status: number,
  extra: Pick<Problem, "detail" | "errors"> = {},
): Problem {
  return {
    type: `urn:oneswasth:problem:${code}`,
    title: PROBLEMS[code].title,
    status,
    code,
    requestId: req.id,
    ...extra,
  };
}

function send(reply: FastifyReply, body: Problem) {
  return reply.status(body.status).type("application/problem+json").send(body);
}

function fromStatus(status: number): ProblemCode {
  if (status === 401) {
    return "unauthorized";
  }
  if (status === 403) {
    return "forbidden";
  }
  if (status === 404) {
    return "not_found";
  }
  if (status === 429) {
    return "rate_limited";
  }
  if (status >= 400 && status < 500) {
    return "validation_failed";
  }
  return "internal_error";
}

export const errorsPlugin = fp(async (app: FastifyInstance) => {
  app.setNotFoundHandler((req, reply) => send(reply, problem(req, "not_found", 404)));

  app.setErrorHandler((err: FastifyError | AppError, req, reply) => {
    if (err instanceof AppError) {
      return send(
        reply,
        problem(req, err.code, err.status, { detail: err.detail, errors: err.errors }),
      );
    }

    if (hasZodFastifySchemaValidationErrors(err)) {
      const errors = err.validation.map((v) => ({
        path: v.instancePath.replace(/^\//, "").replaceAll("/", "."),
        message: v.message ?? "Invalid value",
        ...(v.keyword ? { code: v.keyword } : {}),
      }));
      return send(reply, problem(req, "validation_failed", 400, { errors }));
    }

    // Fastify / plugin errors that carry a client-facing status (413, 429, malformed JSON, ...)
    const status = (err as { statusCode?: number }).statusCode;
    if (typeof status === "number" && status >= 400 && status < 500) {
      return send(reply, problem(req, fromStatus(status), status));
    }

    // The database, Supabase Auth or Storage cannot be reached or was too slow: the client may try again.
    if (isDbUnavailable(err) || isAuthUnavailable(err) || isStorageUnavailable(err)) {
      req.log.error({ err }, "dependency unavailable");
      return send(reply, problem(req, "service_unavailable", 503));
    }

    // Unknown: log full detail server-side, send nothing revealing to the client.
    req.log.error({ err }, "unhandled error");
    return send(reply, problem(req, "internal_error", 500));
  });
});
