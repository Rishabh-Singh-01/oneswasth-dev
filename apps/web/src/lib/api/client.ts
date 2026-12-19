import { Problem, type ProblemCode } from "@oneswasth/shared";
import createClient from "openapi-fetch";
import { getSupabase, isSupabaseConfigured } from "../supabase";
import type { paths } from "./schema";

export const api = createClient<paths>({ baseUrl: import.meta.env.VITE_API_URL ?? "" });

// Every request carries the user's access token. The API decides everything from it: the clinic
// and roles come from the membership, never from anything the browser sends.
api.use({
  async onRequest({ request }) {
    if (!isSupabaseConfigured()) return request;
    const { data } = await getSupabase().auth.getSession();
    const token = data.session?.access_token;
    if (token) request.headers.set("Authorization", `Bearer ${token}`);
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
    const parsed = Problem.safeParse(res.error);
    if (parsed.success)
      throw new ApiError(parsed.data.code, parsed.data.status, parsed.data.requestId);
    throw new ApiError("internal_error", res.response.status);
  }
  return res.data;
}

/** Like `unwrap`, for endpoints that answer 204 with no body: succeeds, or throws ApiError. */
export async function expectNoContent(
  result: Promise<{ error?: unknown; response: Response }>,
): Promise<void> {
  let res: Awaited<typeof result>;
  try {
    res = await result;
  } catch {
    throw new ApiError("internal_error", 0);
  }
  if (res.error !== undefined || !res.response.ok) {
    const parsed = Problem.safeParse(res.error);
    if (parsed.success)
      throw new ApiError(parsed.data.code, parsed.data.status, parsed.data.requestId);
    throw new ApiError("internal_error", res.response.status);
  }
}
