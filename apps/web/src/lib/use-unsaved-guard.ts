import { useEffect } from "react";
import { type Blocker, useBlocker } from "react-router";

/**
 * Where the app itself sends someone whose session or access has ended. Never held back: patient
 * data must not stay on screen because of an unsaved text.
 */
const FORCED = new Set(["/login", "/change-password", "/inactive"]);

/**
 * Holds back leaving the page while `dirty`. Show a dialog while the returned blocker is `blocked`.
 * For a reload or a closed tab the browser asks in its own words.
 */
export function useUnsavedGuard(dirty: boolean): Blocker {
  useEffect(() => {
    if (!dirty) {
      return;
    }
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty]);
  return useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      nextLocation.pathname !== currentLocation.pathname &&
      !FORCED.has(nextLocation.pathname),
  );
}
