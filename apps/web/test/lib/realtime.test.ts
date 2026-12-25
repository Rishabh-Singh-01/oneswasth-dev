import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  rejoin,
  retryConnection,
  STALE_AFTER_MS,
  startLiveUpdates,
  useLiveStatus,
} from "../../src/lib/realtime";
import { fakeSession } from "../app";

vi.mock("../../src/lib/supabase", () => ({
  getSupabase: vi.fn(),
  isSupabaseConfigured: () => true,
}));

const onChange = vi.fn();
let supabase: ReturnType<typeof fakeSession>;
let stop: () => void;

/** The status hook on a started connection. */
async function start() {
  stop = startLiveUpdates("c1", onChange);
  const { result } = renderHook(useLiveStatus);
  await act(async () => vi.advanceTimersByTimeAsync(0));
  return result;
}
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  onChange.mockClear();
  supabase = fakeSession();
});
afterEach(() => {
  stop();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("live updates", () => {
  it("several signals at once cause one read", async () => {
    await start();
    wait(1000);
    onChange.mockClear();
    supabase.live.signal?.();
    supabase.live.signal?.();
    wait(1000);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("a short drop is quiet, a longer one is stale; once back, everything is read again", async () => {
    const status = await start();
    expect(status.current).toBe("live");
    wait(1000);
    onChange.mockClear();
    act(() => supabase.live.status?.("CHANNEL_ERROR"));
    expect(status.current).toBe("reconnecting");
    wait(STALE_AFTER_MS - 1);
    expect(status.current).toBe("reconnecting");
    // Another failed attempt does not start the wait again.
    act(() => supabase.live.status?.("TIMED_OUT"));
    wait(1);
    expect(status.current).toBe("stale");
    expect(onChange).not.toHaveBeenCalled();
    act(() => supabase.live.status?.("SUBSCRIBED"));
    expect(status.current).toBe("live");
    wait(1000);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("Retry notices a network that came back without the browser saying so", async () => {
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const status = await start();
    expect(status.current).toBe("offline");
    act(() => expect(retryConnection()).toBe(false));
    expect(status.current).toBe("offline");
    onLine.mockReturnValue(true);
    act(() => expect(retryConnection()).toBe(true));
    expect(status.current).toBe("live");
  });

  it("a join that failed is tried again when the network returns or on Refresh", async () => {
    supabase.fake.realtime.setAuth
      .mockRejectedValueOnce(new Error("no session"))
      .mockRejectedValueOnce(new Error("no session"));
    const status = await start();
    expect(status.current).toBe("reconnecting");
    wait(STALE_AFTER_MS);
    expect(status.current).toBe("stale");
    await act(async () => void window.dispatchEvent(new Event("online")));
    expect(status.current).toBe("stale");
    await act(async () => rejoin());
    expect(status.current).toBe("live");
    // Once joined, or while stopped, it does nothing.
    rejoin();
    stop();
    rejoin();
    expect(supabase.fake.realtime.setAuth).toHaveBeenCalledTimes(3);
  });

  it("a live client that could not be downloaded is tried again on Refresh", async () => {
    supabase.fake.loadRealtime.mockRejectedValueOnce(new Error("offline"));
    const status = await start();
    wait(STALE_AFTER_MS);
    expect(status.current).toBe("stale");
    await act(async () => rejoin());
    expect(status.current).toBe("live");
  });

  it("stopped while the live client is still loading, it never joins", async () => {
    stop = startLiveUpdates("c1", onChange);
    stop();
    await act(async () => vi.advanceTimersByTimeAsync(0));
    expect(supabase.fake.channel).not.toHaveBeenCalled();
  });

  it("joins with the user's token, and leaves the channel when stopped", async () => {
    await start();
    expect(supabase.fake.realtime.setAuth).toHaveBeenCalled();
    stop();
    expect(supabase.fake.removeChannel).toHaveBeenCalledTimes(1);
    supabase.live.signal?.();
    wait(1000);
    expect(onChange).not.toHaveBeenCalled();
  });
});
