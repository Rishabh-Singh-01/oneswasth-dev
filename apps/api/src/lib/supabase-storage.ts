import { z } from "zod";
import type { AuthClient } from "./supabase-auth";

/**
 * Thin typed `fetch` wrapper over Supabase Storage for one private bucket. The API signs in as a
 * service account that may add and read files there and nothing else (policies in `bootstrap.sql`),
 * so it never holds the secret key and cannot change or delete a stored file.
 */
export const DOCUMENTS_BUCKET = "documents";

/** The account's fixed id and login; `cli storage:setup` creates it and sets its password. */
export const STORAGE_ACCOUNT = {
  id: "00000000-0000-7000-8000-00000000d0c5",
  email: "documents@service.oneswasth.internal",
  /** What the bucket's policies look for. Only the Auth admin API can write `app_metadata`. */
  appMetadata: { service: "documents" },
} as const;

export class StorageApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    // Without the path or a URL: a signed URL opens a patient's document.
    super(`Storage request failed (${code}, ${status})`);
    this.name = "StorageApiError";
  }
}

/** Supabase Storage could not be reached, did not answer in time, or failed itself. */
export const isStorageUnavailable = (err: unknown): boolean =>
  err instanceof StorageApiError && (err.code === "network_error" || err.status >= 500);

/** There is a file at this path already, and it cannot be replaced. */
export const isAlreadyStored = (err: unknown): boolean =>
  err instanceof StorageApiError && err.status === 409;

/**
 * Creates the service account, or sets its password again. Needs the secret key, so it is called
 * by the CLI and the tests only. Safe to repeat.
 */
export async function setUpStorageAccount(
  admin: Pick<AuthClient["admin"], "createUser" | "getUser" | "updateUser">,
  password: string,
): Promise<{ created: boolean }> {
  const { id, email, appMetadata } = STORAGE_ACCOUNT;
  if (await admin.getUser(id)) {
    await admin.updateUser(id, { password, appMetadata });
    return { created: false };
  }
  await admin.createUser({ id, email, password, appMetadata });
  return { created: true };
}

const TIMEOUT_MS = 10_000;
/** A token is renewed this long before it expires. */
const RENEW_BEFORE_MS = 60_000;
/** Enough of a file to recognise its type. */
const HEAD_BYTES = 16;

/** Storage answers most errors with 400 and puts the real status in the body. */
const ErrorBody = z.object({
  statusCode: z.coerce.number().optional(),
  code: z.string().optional(),
});
const SignedUpload = z.object({ url: z.string() });
const SignedDownload = z.object({ signedURL: z.string() });
const ObjectInfo = z.object({
  size: z.number(),
  content_type: z.string().nullish(),
  cache_control: z.string().nullish(),
});
const TokenClaims = z.object({ exp: z.number() });

export type StorageConfig = {
  /** Project URL, e.g. http://127.0.0.1:54321 */
  url: string;
  publishableKey: string;
  password: string;
  auth: Pick<AuthClient, "passwordGrant">;
  /** How long one call may take, body included. */
  timeoutMs?: number;
};

export type StoredFile = {
  sizeBytes: number;
  contentType: string | undefined;
  cacheControl: string | undefined;
  /** The first bytes, to see what the file really is. */
  head: Uint8Array;
};

type Call = { method?: string; body?: unknown; headers?: Record<string, string> };

const expiryOf = (jwt: string): number => {
  const payload = Buffer.from(jwt.split(".")[1] ?? "", "base64url").toString("utf8");
  return TokenClaims.parse(JSON.parse(payload)).exp * 1000;
};

/** The account's access token: kept in memory, shared by calls that need a new one together. */
function tokenSource(cfg: StorageConfig) {
  let current: { token: string; expiresAt: number } | undefined;
  let pending: Promise<string> | undefined;

  const signIn = async () => {
    const { accessToken } = await cfg.auth.passwordGrant(STORAGE_ACCOUNT.email, cfg.password);
    current = { token: accessToken, expiresAt: expiryOf(accessToken) };
    return accessToken;
  };
  return {
    get(): Promise<string> {
      if (current && current.expiresAt - RENEW_BEFORE_MS > Date.now()) {
        return Promise.resolve(current.token);
      }
      pending ??= signIn().finally(() => {
        pending = undefined;
      });
      return pending;
    },
    drop(): void {
      current = undefined;
    },
  };
}

const objectPath = (path: string) =>
  `${DOCUMENTS_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;

function toStorageError(status: number, body: Buffer): StorageApiError {
  let json: unknown;
  try {
    json = JSON.parse(body.toString("utf8"));
  } catch {
    json = {}; // a proxy's error page: the status says enough
  }
  const parsed = ErrorBody.safeParse(json);
  const { statusCode, code } = parsed.success ? parsed.data : {};
  return new StorageApiError(code ?? "unknown_error", statusCode ?? status);
}

const baseOf = (cfg: StorageConfig) => `${cfg.url.replace(/\/$/, "")}/storage/v1`;

/** Calls Storage as the service account and returns the answer's bytes. */
function requester(cfg: StorageConfig) {
  const tokens = tokenSource(cfg);

  async function send(path: string, { method = "GET", body, headers }: Call): Promise<Buffer> {
    const token = await tokens.get();
    let status: number;
    let bytes: Buffer;
    try {
      const res = await fetch(`${baseOf(cfg)}${path}`, {
        method,
        headers: {
          apikey: cfg.publishableKey,
          authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...headers,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(cfg.timeoutMs ?? TIMEOUT_MS),
      });
      status = res.status;
      bytes = Buffer.from(await res.arrayBuffer());
    } catch {
      throw new StorageApiError("network_error", 0);
    }
    if (status >= 400) {
      throw toStorageError(status, bytes);
    }
    return bytes;
  }

  /** Signs in again once if Storage no longer accepts the token (rotated signing keys). */
  return async (path: string, call: Call): Promise<Buffer> => {
    try {
      return await send(path, call);
    } catch (err) {
      if (!(err instanceof StorageApiError && err.code === "InvalidJWT")) {
        throw err;
      }
      tokens.drop();
      return send(path, call);
    }
  };
}

export type StorageClient = ReturnType<typeof createStorageClient>;

export function createStorageClient(cfg: StorageConfig) {
  const base = baseOf(cfg);
  const request = requester(cfg);
  const json = async <S extends z.ZodType>(path: string, call: Call, schema: S) =>
    schema.parse(JSON.parse((await request(path, call)).toString("utf8")));

  return {
    /** A URL that accepts one upload to `path`; refused once a file is there. */
    async createUploadUrl(path: string): Promise<string> {
      const call = { method: "POST", body: {} };
      const { url } = await json(`/object/upload/sign/${objectPath(path)}`, call, SignedUpload);
      return `${base}${url}`;
    },
    /** A URL that opens the file for `expiresInSeconds`; `downloadName` makes it a download. */
    async createDownloadUrl(
      path: string,
      opts: { expiresInSeconds: number; downloadName?: string | undefined },
    ): Promise<string> {
      const call = { method: "POST", body: { expiresIn: opts.expiresInSeconds } };
      const { signedURL } = await json(`/object/sign/${objectPath(path)}`, call, SignedDownload);
      const name = opts.downloadName;
      return `${base}${signedURL}${name ? `&download=${encodeURIComponent(name)}` : ""}`;
    },
    /** What is stored at `path`, or `undefined` when nothing is. */
    async findFile(path: string): Promise<StoredFile | undefined> {
      try {
        const info = await json(`/object/info/${objectPath(path)}`, {}, ObjectInfo);
        const range = { headers: { range: `bytes=0-${HEAD_BYTES - 1}` } };
        const head =
          info.size > 0 ? await request(`/object/authenticated/${objectPath(path)}`, range) : [];
        return {
          sizeBytes: info.size,
          contentType: info.content_type ?? undefined,
          cacheControl: info.cache_control ?? undefined,
          head: Uint8Array.from(head).slice(0, HEAD_BYTES),
        };
      } catch (err) {
        if (err instanceof StorageApiError && err.status === 404) {
          return undefined;
        }
        throw err;
      }
    },
  };
}
