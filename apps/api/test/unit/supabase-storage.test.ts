import { afterEach, describe, expect, it, vi } from "vitest";
import { createStorageClient, isStorageUnavailable } from "../../src/lib/supabase-storage";

const jwt = (lifeSeconds: number) =>
  `h.${Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + lifeSeconds })).toString("base64url")}.s`;

function setup(lifeSeconds = 3600) {
  const passwordGrant = vi.fn(async () => ({
    accessToken: jwt(lifeSeconds),
    refreshToken: "r",
    userId: "u",
  }));
  const client = createStorageClient({
    url: "http://storage.test/",
    publishableKey: "pk",
    password: "SuperSecret-pw-1",
    auth: { passwordGrant },
  });
  return { client, passwordGrant };
}
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const signed = () => answer(200, { url: "/object/upload/sign/documents/a?token=t" });
const spyFetch = () => vi.spyOn(globalThis, "fetch");
afterEach(() => vi.restoreAllMocks());

describe("createStorageClient", () => {
  it("signs in once for calls made together and keeps the token", async () => {
    const { client, passwordGrant } = setup();
    spyFetch().mockImplementation(async () => signed());
    await Promise.all([client.createUploadUrl("a"), client.createUploadUrl("b")]);
    expect(await client.createUploadUrl("c")).toBe(
      "http://storage.test/storage/v1/object/upload/sign/documents/a?token=t",
    );
    expect(passwordGrant).toHaveBeenCalledTimes(1);
  });
  it("renews a token that is about to expire", async () => {
    const { client, passwordGrant } = setup(30);
    spyFetch().mockImplementation(async () => signed());
    await client.createUploadUrl("a");
    await client.createUploadUrl("b");
    expect(passwordGrant).toHaveBeenCalledTimes(2);
  });
  it("signs in again once when Storage refuses the token, and not forever", async () => {
    const { client, passwordGrant } = setup();
    const refused = () => answer(400, { statusCode: "403", code: "InvalidJWT" });
    const spy = spyFetch().mockResolvedValueOnce(refused()).mockResolvedValueOnce(signed());
    await client.createUploadUrl("a");
    expect(passwordGrant).toHaveBeenCalledTimes(2);
    spy.mockImplementation(async () => refused());
    await expect(client.createUploadUrl("b")).rejects.toMatchObject({ code: "InvalidJWT" });
    expect(spy).toHaveBeenCalledTimes(4);
  });
  it("tries again to sign in after a sign-in that failed", async () => {
    const { client, passwordGrant } = setup();
    passwordGrant.mockRejectedValueOnce(new Error("down"));
    spyFetch().mockImplementation(async () => signed());
    await expect(client.createUploadUrl("a")).rejects.toThrow("down");
    await expect(client.createUploadUrl("a")).resolves.toContain("token=t");
  });
  it("reads the real status from the body; the error names no path and no secret", async () => {
    const { client } = setup();
    spyFetch().mockImplementation(async () =>
      answer(400, { statusCode: "409", code: "KeyAlreadyExists", message: "clinic/1/patient/2" }),
    );
    const err = await client.createUploadUrl("clinic/1/patient/2").catch((e) => e);
    expect(err).toMatchObject({ code: "KeyAlreadyExists", status: 409 });
    expect(isStorageUnavailable(err)).toBe(false);
    expect(`${err.message}${err.stack}`).not.toMatch(/patient|SuperSecret/);
  });
  it("tells a missing file from a failure", async () => {
    const { client } = setup();
    const spy = spyFetch().mockImplementation(async () =>
      answer(400, { statusCode: "404", code: "NoSuchKey" }),
    );
    expect(await client.findFile("a")).toBeUndefined();
    spy.mockImplementation(async () => answer(502, {}));
    const failed = await client.findFile("a").catch((e) => e);
    expect(isStorageUnavailable(failed)).toBe(true);
    spy.mockRejectedValue(new Error("ECONNREFUSED http://secret-host"));
    const unreachable = await client.findFile("a").catch((e) => e);
    expect(isStorageUnavailable(unreachable)).toBe(true);
    expect(unreachable.message).not.toContain("secret-host");
  });
});
