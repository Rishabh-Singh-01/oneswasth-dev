import { afterAll, describe, expect, it } from "vitest";
import { createAuthClient } from "../../src/lib/supabase-auth";
import { URLS } from "./env";
import { rawSeed } from "./helpers/raw-seed";

const client = createAuthClient({
  url: URLS.supabaseUrl,
  publishableKey: URLS.publishableKey,
  secretKey: URLS.secretKey,
});
const seed = rawSeed();
const made: string[] = [];
afterAll(async () => {
  await Promise.all(made.map((id) => client.admin.deleteUser(id).catch(() => undefined))); // one test deletes its own
  await seed.cleanup();
});

const email = () => `sa${seed.nextMobile().slice(1)}@users.oneswasth.internal`;
async function user(password = "Temp1234abcd") {
  const e = email();
  const { id } = await client.admin.createUser({ email: e, password });
  made.push(id);
  return { id, email: e, password };
}

describe("supabase-auth against local GoTrue", () => {
  it("passwordGrant returns a session; wrong password is invalid_credentials", async () => {
    const u = await user();
    const s = await client.passwordGrant(u.email, u.password);
    expect(s.userId).toBe(u.id);
    expect(s.accessToken.split(".")).toHaveLength(3);
    await expect(client.passwordGrant(u.email, "Wrong1234xyz")).rejects.toMatchObject({
      code: "invalid_credentials",
      status: 400,
    });
  });
  it("updatePassword uses the user's own token; weak and same passwords have stable codes", async () => {
    const u = await user();
    const { accessToken } = await client.passwordGrant(u.email, u.password);
    await expect(
      client.updatePassword(accessToken, "alllettersnodigits", u.password),
    ).rejects.toMatchObject({ code: "weak_password", status: 422 });
    await expect(client.updatePassword(accessToken, "Short1", u.password)).rejects.toMatchObject({
      code: "weak_password",
    });
    await expect(client.updatePassword(accessToken, u.password, u.password)).rejects.toMatchObject({
      code: "same_password",
    });
    await client.updatePassword(accessToken, "Fresh5678xyz", u.password);
    expect((await client.passwordGrant(u.email, "Fresh5678xyz")).userId).toBe(u.id);
    await expect(client.passwordGrant(u.email, u.password)).rejects.toMatchObject({
      code: "invalid_credentials",
    });
  });
  it("GoTrue requires the current password: a bare access token cannot change it (S3)", async () => {
    const u = await user();
    const { accessToken } = await client.passwordGrant(u.email, u.password);
    const direct = (body: object) =>
      fetch(`${URLS.supabaseUrl}/auth/v1/user`, {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          apikey: URLS.publishableKey,
          authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(body),
      });
    // straight to GoTrue, as an attacker holding only a stolen access token would
    const bare = await direct({ password: "Stolen5678xyz" });
    expect(bare.status).toBe(400);
    expect(((await bare.json()) as { error_code: string }).error_code).toBe(
      "current_password_required",
    );
    await expect(
      client.updatePassword(accessToken, "Stolen5678xyz", "Wrong1234xyz"),
    ).rejects.toMatchObject({ code: "current_password_invalid", status: 400 });
    expect((await client.passwordGrant(u.email, u.password)).userId).toBe(u.id); // unchanged
  });
  it("logout scope=others revokes the other session's refresh token only", async () => {
    const u = await user();
    const keep = await client.passwordGrant(u.email, u.password);
    const other = await client.passwordGrant(u.email, u.password);
    await client.logout(keep.accessToken, "others");
    const refresh = (t: string) =>
      fetch(`${URLS.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: { "content-type": "application/json", apikey: URLS.publishableKey },
        body: JSON.stringify({ refresh_token: t }),
      });
    expect((await refresh(other.refreshToken)).status).toBe(400);
    expect((await refresh(keep.refreshToken)).status).toBe(200);
  });
  it("admin ban blocks sign-in with user_banned; none lifts it; password reset works", async () => {
    const u = await user();
    await client.admin.updateUser(u.id, { banDuration: "876000h" });
    await expect(client.passwordGrant(u.email, u.password)).rejects.toMatchObject({
      code: "user_banned",
    });
    await client.admin.updateUser(u.id, { banDuration: "none", password: "Reset5678xyz" });
    expect((await client.passwordGrant(u.email, "Reset5678xyz")).userId).toBe(u.id);
  });
  it("createUser rejects a duplicate email; getUser and deleteUser round-trip", async () => {
    const u = await user();
    await expect(
      client.admin.createUser({ email: u.email, password: "Temp1234abcd" }),
    ).rejects.toMatchObject({ code: "email_exists" });
    expect(await client.admin.getUser(u.id)).toEqual({ id: u.id });
    await client.admin.deleteUser(u.id);
    expect(await client.admin.getUser(u.id)).toBeNull();
  });
});
