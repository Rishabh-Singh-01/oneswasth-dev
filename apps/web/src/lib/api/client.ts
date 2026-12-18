import { type ProblemCode, ProblemSchema } from "@oneswasth/shared";
import createClient from "openapi-fetch";
import type { paths } from "./schema";

export const api = createClient<paths>({ baseUrl: import.meta.env.VITE_API_URL ?? "" });

/** A problem+json response (or a network failure) as a typed error. UI shows `t('errors:<code>')`. */
export class ApiError extends Error {
  constructor(
    readonly code: ProblemCode,
    readonly status: number,
    readonly requestId?: string,
  ) {
    super(code);
    this.name = "ApiError";
  }
}

/** Unwraps an openapi-fetch result: returns `data` or throws ApiError. */
export async function unwrap<T>(
  result: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let res: Awaited<typeof result>;
  try {
    res = await result;
  } catch {
    throw new ApiError("internal_error", 0);
  }
  if (res.error !== undefined || res.data === undefined) {
    const parsed = ProblemSchema.safeParse(res.error);
    if (parsed.success)
      throw new ApiError(parsed.data.code, parsed.data.status, parsed.data.requestId);
    throw new ApiError("internal_error", res.response.status);
  }
  return res.data;
}
