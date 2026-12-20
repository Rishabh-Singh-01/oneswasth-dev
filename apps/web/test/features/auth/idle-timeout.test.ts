import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACTIVITY_KEY,
  IDLE_LIMIT_MS,
  isIdleExpired,
  startIdleMonitor,
} from "../../../src/features/auth/idle-timeout";

const H = 60 * 60 * 1000;
const MIN = 60 * 1000;

describe("idle timeout", () => {
  let expired: ReturnType<typeof vi.fn<() => void>>;
  let stop: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-05T09:00:00Z"));
    localStorage.clear();
    expired = vi.fn<() => void>();
  });
  afterEach(() => {
    stop?.();
    vi.useRealTimers();
  });

  const start = () => {
    stop = startIdleMonitor({ onExpired: expired });
  };

  it("is 2 hours", () => {
    expect(IDLE_LIMIT_MS).toBe(2 * H);
  });

  it("keeps the session at 1h59m and ends it after 2h", () => {
    localStorage.setItem(ACTIVITY_KEY, String(Date.now()));
    start();
    vi.advanceTimersByTime(2 * H - MIN);
    expect(expired).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2 * MIN);
    expect(expired).toHaveBeenCalled();
  });

  it("user input restarts the clock", () => {
    localStorage.setItem(ACTIVITY_KEY, String(Date.now()));
    start();
    vi.advanceTimersByTime(1.5 * H);
    window.dispatchEvent(new Event("pointerdown"));
    vi.advanceTimersByTime(1.5 * H);
    expect(expired).not.toHaveBeenCalled();
    vi.advanceTimersByTime(H);
    expect(expired).toHaveBeenCalled();
  });

  it("keyboard and touch count too", () => {
    localStorage.setItem(ACTIVITY_KEY, String(Date.now()));
    start();
    vi.advanceTimersByTime(1.9 * H);
    window.dispatchEvent(new Event("keydown"));
    vi.advanceTimersByTime(1.9 * H);
    window.dispatchEvent(new Event("touchstart"));
    vi.advanceTimersByTime(1.9 * H);
    expect(expired).not.toHaveBeenCalled();
  });

  it("background work does not count (no events, only timers and tab visibility)", () => {
    localStorage.setItem(ACTIVITY_KEY, String(Date.now()));
    start();
    const poll = setInterval(() => document.dispatchEvent(new Event("visibilitychange")), 5_000);
    vi.advanceTimersByTime(2 * H + 2 * MIN);
    clearInterval(poll);
    expect(expired).toHaveBeenCalled();
  });

  it("writes the activity time at most once every 30 seconds", () => {
    start();
    const spy = vi.spyOn(Storage.prototype, "setItem");
    for (let i = 0; i < 10; i++) {
      window.dispatchEvent(new Event("pointerdown"));
    }
    expect(spy).toHaveBeenCalledTimes(0); // the first write happened at start
    vi.advanceTimersByTime(31_000);
    window.dispatchEvent(new Event("pointerdown"));
    window.dispatchEvent(new Event("pointerdown"));
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it("activity in another tab (shared storage) keeps this tab signed in", () => {
    localStorage.setItem(ACTIVITY_KEY, String(Date.now()));
    start();
    vi.advanceTimersByTime(1.5 * H);
    localStorage.setItem(ACTIVITY_KEY, String(Date.now())); // the other tab's write
    vi.advanceTimersByTime(1.5 * H);
    expect(expired).not.toHaveBeenCalled();
  });

  it("checks again when the window regains focus", () => {
    localStorage.setItem(ACTIVITY_KEY, String(Date.now() - 3 * H));
    start();
    window.dispatchEvent(new Event("focus"));
    expect(expired).toHaveBeenCalled();
  });

  it("a stale record is detected without waiting (session left from yesterday)", () => {
    localStorage.setItem(ACTIVITY_KEY, String(Date.now() - 20 * H));
    expect(isIdleExpired(localStorage, Date.now())).toBe(true);
  });

  it("no record is not expired, and starting records the first activity", () => {
    expect(isIdleExpired(localStorage, Date.now())).toBe(false);
    start();
    expect(localStorage.getItem(ACTIVITY_KEY)).toBe(String(Date.now()));
  });

  it("stops listening after stop()", () => {
    localStorage.setItem(ACTIVITY_KEY, String(Date.now()));
    start();
    stop();
    vi.advanceTimersByTime(3 * H);
    expect(expired).not.toHaveBeenCalled();
  });
});
