import { Problem, type ProblemCode } from "@oneswasth/shared";
import createClient from "openapi-fetch";
import { config } from "../../config";
import { getSupabase, isSupabaseConfigured } from "../supabase";
import type { paths } from "./schema";

export const api = createClient<paths>({ baseUrl: config.apiUrl });

// Every request carries the user's access token. The API decides everything from it: the clinic
// and roles come from the membership, never from anything the browser sends.
api.use({
  async onRequest({ request }) {
    if (!isSupabaseConfigured()) {
      return request;
    }
    const { data } = await getSupabase().auth.getSession();
    const token = data.session?.access_token;
    if (token) {
      request.headers.set("Authorization", `Bearer ${token}`);
    }
    return request;
  },
});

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

/** The ApiError for a failed openapi-fetch result: its problem+json, or a generic one. */
function toApiError(res: { error?: unknown; response: Response }): ApiError {
  const parsed = Problem.safeParse(res.error);
  if (parsed.success) {
    return new ApiError(parsed.data.code, parsed.data.status, parsed.data.requestId);
  }
  return new ApiError("internal_error", res.response.status);
}

/** Awaits a request; a network failure becomes `ApiError("internal_error", 0)`. */
async function settle<R>(result: Promise<R>): Promise<R> {
  try {
    return await result;
  } catch {
    throw new ApiError("internal_error", 0);
  }
}

/** The `errors:` i18n key for any thrown value (unknown errors read as `internal_error`). */
export const errorKey = (err: unknown): `errors:${ProblemCode}` =>
  `errors:${err instanceof ApiError ? err.code : "internal_error"}`;

/** Unwraps an openapi-fetch result: returns `data` or throws ApiError. */
export async function unwrap<T>(
  result: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const res = await settle(result);
  if (res.error !== undefined || res.data === undefined) {
    throw toApiError(res);
  }
  return res.data;
}

/** Like `unwrap`, for endpoints that answer 204 with no body: succeeds, or throws ApiError. */
export async function expectNoContent(
  result: Promise<{ error?: unknown; response: Response }>,
): Promise<void> {
  const res = await settle(result);
  if (res.error !== undefined || !res.response.ok) {
    throw toApiError(res);
  }
}
