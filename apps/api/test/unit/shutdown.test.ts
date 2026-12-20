import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onShutdown } from "../../src/lib/shutdown";

const log = { info: vi.fn() };
let exit: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers();
  exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  process.removeAllListeners("SIGTERM");
  process.removeAllListeners("SIGINT");
});

describe("onShutdown", () => {
  it("exits 0 when stop resolves", async () => {
    onShutdown(log, () => Promise.resolve());
    process.emit("SIGTERM");
    await vi.advanceTimersByTimeAsync(0);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it("exits 1 when stop rejects", async () => {
    onShutdown(log, () => Promise.reject(new Error("boom")));
    process.emit("SIGTERM");
    await vi.advanceTimersByTimeAsync(0);
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("forces exit 1 when stop hangs", async () => {
    onShutdown(log, () => new Promise(() => undefined), 10_000);
    process.emit("SIGTERM");
    await vi.advanceTimersByTimeAsync(9_999);
    expect(exit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(exit).toHaveBeenCalledWith(1);
  });
});
