import { describe, expect, it, vi } from "vitest";
import { confirmTarget, describeTarget, needsConfirmation } from "../../src/cli/confirm";

const local = { APP_ENV: "local", SUPABASE_URL: "http://127.0.0.1:54321" };
const staging = { APP_ENV: "staging", SUPABASE_URL: "https://abc.supabase.co" };

describe("CLI confirmation", () => {
  it("needs none for local, or with --yes", () => {
    expect(needsConfirmation(local, false)).toBe(false);
    expect(needsConfirmation(staging, true)).toBe(false);
    expect(needsConfirmation(staging, false)).toBe(true);
    expect(needsConfirmation({ ...staging, APP_ENV: "prod" }, undefined)).toBe(true);
  });
  it("describes the target by environment and host only", () => {
    expect(describeTarget(staging)).toBe("staging (abc.supabase.co)");
  });
  it("does not ask for local", async () => {
    const ask = vi.fn();
    await confirmTarget(local, false, ask);
    expect(ask).not.toHaveBeenCalled();
  });
  it("proceeds when the environment name is typed, and aborts otherwise", async () => {
    await expect(confirmTarget(staging, false, async () => "staging")).resolves.toBeUndefined();
    await expect(confirmTarget(staging, false, async () => "yes")).rejects.toThrow(/Aborted/);
    await expect(confirmTarget(staging, false, async () => "")).rejects.toThrow(/Aborted/);
  });
});
