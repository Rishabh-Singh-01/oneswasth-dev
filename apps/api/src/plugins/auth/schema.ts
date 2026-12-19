import { Problem } from "@oneswasth/shared";
import type { z } from "zod";

/** OpenAPI `security` entry for routes behind the pipeline. */
const bearerSecurity = [{ bearerAuth: [] }];

type Spec = {
  tags: string[];
  summary: string;
  body?: z.ZodType;
  params?: z.ZodType;
  querystring?: z.ZodType;
  response: Record<number, z.ZodType>;
};

/**
 * The route schema for anything behind the auth pipeline: adds `security` and the pipeline's own
 * `401`/`403`/`503` problems, plus `400` when the route validates a body, params or query. The route's
 * own `response` entries win. (Done here, not in an `onRoute` hook, because `@fastify/swagger`
 * registers before the auth plugin and would not see a mutated schema.)
 */
export function guardedSchema<S extends Spec>(spec: S) {
  const validated = spec.body || spec.params || spec.querystring;
  return {
    ...spec,
    security: bearerSecurity,
    response: {
      401: Problem,
      403: Problem,
      503: Problem,
      ...(validated ? { 400: Problem } : {}),
      ...spec.response,
    },
  } as S & {
    security: typeof bearerSecurity;
    response: S["response"] & {
      400: typeof Problem;
      401: typeof Problem;
      403: typeof Problem;
      503: typeof Problem;
    };
  };
}
