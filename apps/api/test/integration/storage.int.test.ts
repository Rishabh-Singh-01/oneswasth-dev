import { newId } from "@oneswasth/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthClient } from "../../src/lib/supabase-auth";
import {
  createStorageClient,
  DOCUMENTS_BUCKET,
  STORAGE_ACCOUNT,
  setUpStorageAccount,
} from "../../src/lib/supabase-storage";
import { URLS } from "./env";
import { gotrue } from "./helpers/gotrue";
import { rawSeed } from "./helpers/raw-seed";

/**
 * What the design of the document files rests on (ADR §7), against the real local Storage: the
 * API's account can add and read, nobody can change a stored file, and no one else gets in.
 */
const auth = createAuthClient({
  url: URLS.supabaseUrl,
  publishableKey: URLS.publishableKey,
  secretKey: URLS.secretKey,
});
const storage = createStorageClient({
  url: URLS.supabaseUrl,
  publishableKey: URLS.publishableKey,
  password: URLS.storagePassword,
  auth,
});
const seed = rawSeed();
const folder = `test/${newId()}`;
const paths: string[] = [];
const newPath = () => {
  const path = `${folder}/${newId()}`;
  paths.push(path);
  return path;
};
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0]);
const TOO_LARGE = new Uint8Array(10 * 1024 * 1024 + 1);

const put = (
  url: string,
  body: Uint8Array<ArrayBuffer> = JPEG,
  headers: Record<string, string> = {},
) =>
  fetch(url, {
    method: "PUT",
    headers: { "content-type": "image/jpeg", "cache-control": "no-store", ...headers },
    body,
  });
const call = (method: string, path: string, token: string, body?: object) =>
  fetch(`${URLS.supabaseUrl}/storage/v1${path}`, {
    method,
    headers: {
      apikey: URLS.publishableKey,
      authorization: `Bearer ${token}`,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
const codeOf = async (res: Response) => ((await res.json()) as { code?: string }).code;

let stored: string;
let usedUploadUrl: string;
let staffId: string;
let staffToken: string;
beforeAll(async () => {
  stored = newPath();
  usedUploadUrl = await storage.createUploadUrl(stored);
  expect((await put(usedUploadUrl)).status).toBe(200);
  const mobile = seed.nextMobile();
  staffId = await gotrue.createUser(mobile);
  staffToken = await gotrue.signIn(mobile);
});
afterAll(async () => {
  await fetch(`${URLS.supabaseUrl}/storage/v1/object/${DOCUMENTS_BUCKET}`, {
    method: "DELETE",
    headers: {
      apikey: URLS.secretKey,
      authorization: `Bearer ${URLS.secretKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ prefixes: paths }),
  });
  await gotrue.deleteUser(staffId);
  await seed.cleanup();
});

describe("the storage account", () => {
  it("issues an upload URL and reads back what was stored", async () => {
    expect(await storage.findFile(stored)).toEqual({
      sizeBytes: JPEG.length,
      contentType: "image/jpeg",
      cacheControl: "no-store",
      head: JPEG,
    });
    expect(await storage.findFile(newPath())).toBeUndefined();
  });
  it("issues a download URL that ends, with a file name when asked", async () => {
    const url = await storage.createDownloadUrl(stored, { expiresInSeconds: 1 });
    const res = await fetch(url);
    expect(res.status).toBe(200);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(JPEG);
    const named = await storage.createDownloadUrl(stored, {
      expiresInSeconds: 60,
      downloadName: "report 1.jpg",
    });
    expect((await fetch(named)).headers.get("content-disposition")).toMatch(/^attachment/);
    await new Promise((done) => setTimeout(done, 2_100)); // `exp` counts whole seconds
    expect((await fetch(url)).status).toBe(400);
  });
  it("a stored file cannot be uploaded over, also with a URL that is still valid", async () => {
    const other = Uint8Array.from([...JPEG, 1, 2, 3]);
    expect(await codeOf(await put(usedUploadUrl, other))).toBe("KeyAlreadyExists");
    expect(await codeOf(await put(usedUploadUrl, other, { "x-upsert": "true" }))).toBe(
      "KeyAlreadyExists",
    );
    await expect(storage.createUploadUrl(stored)).rejects.toMatchObject({ status: 409 });
    expect((await storage.findFile(stored))?.sizeBytes).toBe(JPEG.length);
  });
  it("cannot delete, overwrite or move a file, even with its own token", async () => {
    const { accessToken } = await auth.passwordGrant(STORAGE_ACCOUNT.email, URLS.storagePassword);
    const object = `/object/${DOCUMENTS_BUCKET}/${stored}`;
    const move = {
      bucketId: DOCUMENTS_BUCKET,
      sourceKey: stored,
      destinationKey: `${stored}-moved`,
    };
    const tries = [
      await call("DELETE", object, accessToken),
      await call("PUT", object, accessToken, {}),
      await call("POST", "/object/move", accessToken, move),
    ];
    expect(tries.map((r) => r.ok)).toEqual([false, false, false]);
    expect((await storage.findFile(stored))?.sizeBytes).toBe(JPEG.length);
  });
  it("setting it up again keeps the account and the password works", async () => {
    expect(await setUpStorageAccount(auth.admin, URLS.storagePassword)).toEqual({ created: false });
    const session = await auth.passwordGrant(STORAGE_ACCOUNT.email, URLS.storagePassword);
    expect(session.userId).toBe(STORAGE_ACCOUNT.id);
  });
});

describe("the bucket", () => {
  it("refuses another file type and a file over 10 MB", async () => {
    const [html, large] = [newPath(), newPath()];
    const asHtml = await put(await storage.createUploadUrl(html), JPEG, {
      "content-type": "text/html",
    });
    expect(await codeOf(asHtml)).toBe("InvalidMimeType");
    expect(await codeOf(await put(await storage.createUploadUrl(large), TOO_LARGE))).toBe(
      "EntityTooLarge",
    );
    expect(await storage.findFile(html)).toBeUndefined();
    expect(await storage.findFile(large)).toBeUndefined();
  });
  it("gives a clinic user and a visitor nothing: no list, read, link or upload", async () => {
    for (const token of [staffToken, URLS.publishableKey]) {
      const list = await call("POST", `/object/list/${DOCUMENTS_BUCKET}`, token, {
        prefix: folder,
      });
      expect(await list.json()).toEqual([]);
      const refused = [
        await call("GET", `/object/authenticated/${DOCUMENTS_BUCKET}/${stored}`, token),
        await call("GET", `/object/public/${DOCUMENTS_BUCKET}/${stored}`, token),
        await call("POST", `/object/sign/${DOCUMENTS_BUCKET}/${stored}`, token, { expiresIn: 60 }),
        await call("POST", `/object/upload/sign/${DOCUMENTS_BUCKET}/${newPath()}`, token, {}),
      ];
      expect(refused.map((r) => r.ok)).toEqual([false, false, false, false]);
    }
  });
});
