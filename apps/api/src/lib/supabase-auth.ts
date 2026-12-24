import { Uuid } from "@oneswasth/shared";
import { z } from "zod";

/**
 * Thin typed `fetch` wrapper over Supabase Auth (GoTrue). No supabase-js on the server.
 * Errors carry GoTrue's `error_code` (e.g. `weak_password`, `invalid_credentials`, `user_banned`)
 * and never include request bodies, so passwords cannot leak through an error message.
 */
export class AuthApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "AuthApiError";
  }
}

/** Supabase Auth could not be reached, did not answer in time, or failed itself. */
export const isAuthUnavailable = (err: unknown): boolean =>
  err instanceof AuthApiError && (err.code === "network_error" || err.status >= 500);

const TIMEOUT_MS = 10_000;

const ErrorBody = z
  .object({
    error_code: z.string().optional(),
    error: z.string().optional(),
    msg: z.string().optional(),
    error_description: z.string().optional(),
    message: z.string().optional(),
  })
  .loose();

const UserBody = z.object({ id: z.uuid() }).loose();
const SessionBody = z
  .object({ access_token: z.string(), refresh_token: z.string(), user: UserBody })
  .loose();

export type AuthSession = { accessToken: string; refreshToken: string; userId: string };

export type AuthClientConfig = {
  /** Project URL, e.g. http://127.0.0.1:54321 */
  url: string;
  /** Publishable key: used for user-level calls. Safe to hold in the API. */
  publishableKey?: string;
  /** Secret (service-role) key: admin calls only. CLI and integration tests; never the API. */
  secretKey?: string;
  /** How long one call may take, body included. */
  timeoutMs?: number;
};

export function createAuthClient(cfg: AuthClientConfig) {
  const base = `${cfg.url.replace(/\/$/, "")}/auth/v1`;

  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: GEN-FN-1 — one HTTP call with network, status, and body error mapping in sequence
  async function request<S extends z.ZodType | null>(
    path: string,
    init: { method: string; key: string | undefined; bearer?: string; body?: unknown },
    schema: S,
  ): Promise<S extends z.ZodType ? z.infer<S> : null> {
    if (!init.key) {
      throw new AuthApiError("missing_key", 0, "Supabase key not configured");
    }
    let res: Response;
    let text: string;
    try {
      res = await fetch(`${base}${path}`, {
        method: init.method,
        headers: {
          "content-type": "application/json",
          apikey: init.key,
          authorization: `Bearer ${init.bearer ?? init.key}`,
        },
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
        signal: AbortSignal.timeout(cfg.timeoutMs ?? TIMEOUT_MS),
      });
      text = await res.text();
    } catch {
      throw new AuthApiError("network_error", 0, "Could not reach Supabase Auth");
    }
    const json: unknown = text ? safeJson(text) : null;
    if (!res.ok) {
      const e = ErrorBody.safeParse(json);
      const b = e.success ? e.data : {};
      throw new AuthApiError(
        b.error_code ?? b.error ?? "unknown_error",
        res.status,
        b.msg ?? b.error_description ?? b.message ?? `Auth request failed (${res.status})`,
      );
    }
    return (schema ? schema.parse(json) : null) as never;
  }

  /** Admin paths embed the id: refuse anything that is not a UUID, and encode it regardless. */
  const adminPath = (id: string): string => {
    if (!Uuid.safeParse(id).success) {
      throw new AuthApiError("invalid_id", 0, "Not a valid user id");
    }
    return `/admin/users/${encodeURIComponent(id)}`;
  };

  const user = { key: cfg.publishableKey };
  const admin = { key: cfg.secretKey };

  return {
    /** Verify a password. Success creates a session the caller should discard with `logout(..., "local")`. */
    async passwordGrant(email: string, password: string): Promise<AuthSession> {
      const r = await request(
        "/token?grant_type=password",
        { method: "POST", ...user, body: { email, password } },
        SessionBody,
      );
      return { accessToken: r.access_token, refreshToken: r.refresh_token, userId: r.user.id };
    },
    /**
     * Change the password of the user who owns `accessToken`. GoTrue checks `currentPassword`
     * itself (`GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_CURRENT_PASSWORD`, the Auth setting
     * "Require current password when updating"): a wrong one is `current_password_invalid`, a
     * missing one `current_password_required`. With the setting on, a bare access token cannot
     * change a password by calling GoTrue directly either.
     */
    async updatePassword(
      accessToken: string,
      password: string,
      currentPassword: string,
    ): Promise<void> {
      await request(
        "/user",
        {
          method: "PUT",
          ...user,
          bearer: accessToken,
          body: { password, current_password: currentPassword },
        },
        null,
      );
    },
    async logout(accessToken: string, scope: "local" | "others" | "global"): Promise<void> {
      await request(
        `/logout?scope=${scope}`,
        { method: "POST", ...user, bearer: accessToken },
        null,
      );
    },
    admin: {
      async createUser(input: { email: string; password: string }): Promise<{ id: string }> {
        const r = await request(
          "/admin/users",
          { method: "POST", ...admin, body: { ...input, email_confirm: true } },
          UserBody,
        );
        return { id: r.id };
      },
      /** `banDuration`: a Go duration such as "876000h", or "none" to lift a ban. */
      async updateUser(
        id: string,
        patch: { password?: string; banDuration?: string },
      ): Promise<void> {
        await request(
          adminPath(id),
          {
            method: "PUT",
            ...admin,
            body: {
              ...(patch.password === undefined ? {} : { password: patch.password }),
              ...(patch.banDuration === undefined ? {} : { ban_duration: patch.banDuration }),
            },
          },
          null,
        );
      },
      /** Only to undo a half-finished provisioning. */
      async deleteUser(id: string): Promise<void> {
        await request(adminPath(id), { method: "DELETE", ...admin }, null);
      },
      /** `null` when the auth user does not exist. */
      async getUser(id: string): Promise<{ id: string } | null> {
        try {
          const r = await request(adminPath(id), { method: "GET", ...admin }, UserBody);
          return { id: r.id };
        } catch (e) {
          if (e instanceof AuthApiError && e.status === 404) {
            return null;
          }
          throw e;
        }
      },
    },
  };
}

export type AuthClient = ReturnType<typeof createAuthClient>;

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
