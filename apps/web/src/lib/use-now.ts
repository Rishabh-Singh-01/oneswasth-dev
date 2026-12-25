import { useEffect, useState } from "react";

const TICK_MS = 15_000;

/** The current time in ms, updated often enough for "12 min" labels. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/**
 * The server's current time in ms, for waiting times: a front-desk PC's clock can be wrong.
 * `serverTime` is what the API said, `receivedAt` when it arrived on this device's clock.
 */
export function useServerNow(serverTime: string, receivedAt: number): number {
  const now = Math.max(useNow(), receivedAt);
  return Date.parse(serverTime) + (now - receivedAt);
}
