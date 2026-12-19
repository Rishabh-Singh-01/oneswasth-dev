import { loginEmailFor, type MobileE164 } from "@oneswasth/shared";
import { URLS } from "../env";

const TEMP_PASSWORD = "Temp1234abcd";

/** The few GoTrue response fields the tests read. */
type GoTrueBody = { id?: string; access_token?: string; error_code?: string; msg?: string };

const call = async (path: string, init: RequestInit & { key?: string } = {}) => {
  const key = init.key ?? URLS.publishableKey;
  const res = await fetch(`${URLS.supabaseUrl}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      apikey: key,
      ...(init.key ? { authorization: `Bearer ${key}` } : {}),
      ...init.headers,
    },
  });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as GoTrueBody };
};

/**
 * Minimal GoTrue client for integration tests. WP5's platform services and WP9's fixtures
 * replace the create/sign-in paths; this exists so the pipeline can be tested on real tokens.
 */
export const gotrue = {
  async createUser(mobile: string, password = TEMP_PASSWORD): Promise<string> {
    const r = await call("/auth/v1/admin/users", {
      method: "POST",
      key: URLS.secretKey,
      body: JSON.stringify({
        email: loginEmailFor(mobile as MobileE164),
        password,
        email_confirm: true,
      }),
    });
    if (r.status !== 200)
      throw new Error(`createUser failed: ${r.status} ${JSON.stringify(r.body)}`);
    if (!r.body.id) throw new Error("createUser: no id in response");
    return r.body.id;
  },
  async signIn(mobile: string, password = TEMP_PASSWORD): Promise<string> {
    const r = await call("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: JSON.stringify({ email: loginEmailFor(mobile as MobileE164), password }),
    });
    if (r.status !== 200) throw new Error(`signIn failed: ${r.status} ${JSON.stringify(r.body)}`);
    if (!r.body.access_token) throw new Error("signIn: no access_token in response");
    return r.body.access_token;
  },
  async deleteUser(id: string): Promise<void> {
    await call(`/auth/v1/admin/users/${id}`, { method: "DELETE", key: URLS.secretKey });
  },
};
