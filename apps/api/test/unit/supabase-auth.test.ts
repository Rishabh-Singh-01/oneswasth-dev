import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthApiError, createAuthClient } from "../../src/lib/supabase-auth";

const client = createAuthClient({
  url: "http://auth.test/",
  publishableKey: "pk",
  secretKey: "sk",
});
const reply = (status: number, body: unknown) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(body), { status }));
afterEach(() => vi.restoreAllMocks());

/** The headers of the nth fetch call. */
const headersOf = (spy: { mock: { calls: unknown[][] } }, n: number): Record<string, string> =>
  ((spy.mock.calls[n]?.[1] as RequestInit | undefined)?.headers ?? {}) as Record<string, string>;

describe("createAuthClient", () => {
  it("maps GoTrue errors to AuthApiError(code, status), never echoing the request", async () => {
    reply(422, {
      code: 422,
      error_code: "weak_password",
      msg: "Password should contain letters and digits",
    });
    const err = await client
      .updatePassword("tok", "SuperSecret-pw-1", "Current-pw-2")
      .catch((e) => e);
    expect(err).toBeInstanceOf(AuthApiError);
    expect(err).toMatchObject({ code: "weak_password", status: 422 });
    expect(JSON.stringify([err.message, err.stack])).not.toContain("SuperSecret-pw-1");
  });
  it("maps the OAuth-style error body too", async () => {
    reply(400, { error: "invalid_grant", error_description: "Invalid login credentials" });
    await expect(client.passwordGrant("a@b", "x")).rejects.toMatchObject({
      code: "invalid_grant",
      status: 400,
    });
  });
  it("turns a network failure into a network_error without leaking details", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("ECONNREFUSED http://secret-host"));
    const err = await client.admin.getUser("0190f3a0-0000-7000-8000-000000000001").catch((e) => e);
    expect(err).toMatchObject({ code: "network_error", status: 0 });
    expect(err.message).not.toContain("secret-host");
  });
  it("uses the publishable key for user calls and the secret key for admin calls", async () => {
    const spy = reply(200, { id: "0190f3a0-0000-7000-8000-000000000001" });
    await client.admin.createUser({ email: "a@b", password: "Aa123456" });
    const admin = headersOf(spy, 0);
    expect(admin).toMatchObject({ apikey: "sk", authorization: "Bearer sk" });
    spy.mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: "a",
          refresh_token: "r",
          user: { id: "0190f3a0-0000-7000-8000-000000000001" },
        }),
      ),
    );
    await client.passwordGrant("a@b", "x");
    const user = headersOf(spy, 1);
    expect(user).toMatchObject({ apikey: "pk", authorization: "Bearer pk" });
  });
  it("a user call carries the user's own access token as the bearer", async () => {
    const spy = reply(200, {});
    await client.updatePassword("user-token", "Aa123456", "Old123456");
    expect(headersOf(spy, 0).authorization).toBe("Bearer user-token");
    const init = (spy.mock.calls[0]?.[1] ?? {}) as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({
      password: "Aa123456",
      current_password: "Old123456",
    });
  });
  it("refuses admin calls without a secret key (the API process never has one)", async () => {
    const apiOnly = createAuthClient({ url: "http://auth.test", publishableKey: "pk" });
    const spy = vi.spyOn(globalThis, "fetch");
    await expect(
      apiOnly.admin.deleteUser("0190f3a0-0000-7000-8000-000000000001"),
    ).rejects.toMatchObject({ code: "missing_key" });
    expect(spy).not.toHaveBeenCalled();
  });
  it("getUser returns null for a 404 and rethrows other errors", async () => {
    reply(404, { error_code: "user_not_found", msg: "User not found" });
    expect(await client.admin.getUser("0190f3a0-0000-7000-8000-000000000001")).toBeNull();
    reply(500, { msg: "boom" });
    await expect(
      client.admin.getUser("0190f3a0-0000-7000-8000-000000000001"),
    ).rejects.toMatchObject({ status: 500 });
  });
});

describe("admin paths", () => {
  it("refuses an id that is not a UUID, before any request", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    for (const id of ["../users", "abc/def", "x?y=1", ""]) {
      await expect(client.admin.getUser(id)).rejects.toMatchObject({ code: "invalid_id" });
      await expect(client.admin.updateUser(id, { banDuration: "none" })).rejects.toMatchObject({
        code: "invalid_id",
      });
      await expect(client.admin.deleteUser(id)).rejects.toMatchObject({ code: "invalid_id" });
    }
    expect(spy).not.toHaveBeenCalled();
  });
  it("uses the id as one path segment for a valid UUID", async () => {
    const id = "0190f3a0-0000-7000-8000-000000000001";
    const spy = reply(200, { id });
    await client.admin.getUser(id);
    expect(spy.mock.calls[0]?.[0]).toBe(`http://auth.test/auth/v1/admin/users/${id}`);
  });
});

describe("time limit", () => {
  /** A fetch that never answers, but honours its abort signal as the real one does. */
  const hang = (signal: AbortSignal | null | undefined) =>
    new Promise<never>((_, reject) => {
      signal?.addEventListener("abort", () => reject(signal.reason));
    });
  const impatient = createAuthClient({
    url: "http://auth.test",
    publishableKey: "pk",
    timeoutMs: 20,
  });

  it("gives up on a server that never answers", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) => hang(init?.signal));
    await expect(impatient.logout("tok", "others")).rejects.toMatchObject({
      code: "network_error",
    });
  });
  it("gives up on a body that never ends", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const res = new Response("{}");
      vi.spyOn(res, "text").mockImplementation(() => hang(init?.signal));
      return res;
    });
    await expect(impatient.logout("tok", "others")).rejects.toMatchObject({
      code: "network_error",
    });
  });
});
