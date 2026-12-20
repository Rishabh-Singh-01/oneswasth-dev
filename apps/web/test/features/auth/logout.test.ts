import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { loginPath, performLogout } from "../../../src/features/auth/logout";

function memoryStorage(entries: Record<string, string>): Storage {
  const m = new Map(Object.entries(entries));
  return {
    get length() {
      return m.size;
    },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
  };
}

describe("performLogout", () => {
  it("ends the session, empties the cache and app storage, keeps the language, then goes to login", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(["me"], { secret: "clinic data" });
    const local = memoryStorage({
      "oneswasth.lang": "hi",
      "oneswasth.auth": "token",
      "oneswasth.draft": "x",
      "other.app": "keep",
    });
    const session = memoryStorage({ "oneswasth.idle": "1" });
    const signOut = vi.fn(async () => ({}));
    const navigate = vi.fn();

    await performLogout({ signOut, queryClient, storages: [local, session], navigate }, "expired");

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(["me"])).toBeUndefined();
    expect(local.getItem("oneswasth.lang")).toBe("hi");
    expect(local.getItem("oneswasth.auth")).toBeNull();
    expect(local.getItem("oneswasth.draft")).toBeNull();
    expect(local.getItem("other.app")).toBe("keep");
    expect(session.getItem("oneswasth.idle")).toBeNull();
    expect(navigate).toHaveBeenCalledWith("/login?reason=expired", { replace: true });
  });

  it("still clears everything when the Supabase sign-out fails", async () => {
    const queryClient = new QueryClient();
    const local = memoryStorage({ "oneswasth.auth": "token" });
    const navigate = vi.fn();
    await performLogout(
      {
        signOut: () => Promise.reject(new Error("offline")),
        queryClient,
        storages: [local],
        navigate,
      },
      "deactivated",
    );
    expect(local.getItem("oneswasth.auth")).toBeNull();
    expect(navigate).toHaveBeenCalledWith("/login?reason=deactivated", { replace: true });
  });

  it("runs once when several failing requests ask at the same time", async () => {
    const signOut = vi.fn(async () => ({}));
    const deps = {
      signOut,
      queryClient: new QueryClient(),
      storages: [memoryStorage({})],
      navigate: vi.fn(),
    };
    await Promise.all([
      performLogout(deps, "expired"),
      performLogout(deps, "expired"),
      performLogout(deps, "expired"),
    ]);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(deps.navigate).toHaveBeenCalledTimes(1);
  });

  it("plain sign-out goes to /login with no reason", () => {
    expect(loginPath()).toBe("/login");
  });
});
