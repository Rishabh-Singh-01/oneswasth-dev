import { useSyncExternalStore } from "react";
import { getSupabase } from "./supabase";

/**
 * Live updates (ADR §5). The API sends a signal without patient data on the clinic's private
 * channel when something changed; the screen then reads the current state from the API. There is no
 * polling: after a lost connection everything is read again once.
 */

/**
 * `reconnecting` turns into `stale` when it lasts, so a short drop does not alarm anyone.
 * `offline`: the browser itself has no network.
 */
export type LiveStatus = "live" | "reconnecting" | "stale" | "offline";

/** How long the connection may be gone before the screen says it may be out of date. */
export const STALE_AFTER_MS = 5000;
/** One command can send several signals; they are answered with one read. */
const COALESCE_MS = 100;

let status: LiveStatus = "reconnecting";
const listeners = new Set<() => void>();

function setStatus(next: LiveStatus) {
  if (next !== status) {
    status = next;
    for (const listener of listeners) {
      listener();
    }
  }
}

/** Set while live updates run. */
let recheck: (() => void) | undefined;

/**
 * Looks at the network again: a computer that wakes up does not always announce it. Returns whether
 * the browser is online now.
 */
export function retryConnection(): boolean {
  recheck?.();
  return navigator.onLine;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useLiveStatus = (): LiveStatus => useSyncExternalStore(subscribe, () => status);

/**
 * Listens to the clinic's signals until the returned function is called. `onChange` runs after a
 * signal, and each time the connection is back, because signals sent meanwhile are lost.
 */
export function startLiveUpdates(clinicId: string, onChange: () => void): () => void {
  const supabase = getSupabase();
  let stopped = false;
  let joined = false;
  let staleTimer: ReturnType<typeof setTimeout> | undefined;
  let changeTimer: ReturnType<typeof setTimeout> | undefined;

  const update = () => {
    if (stopped) {
      return;
    }
    if (navigator.onLine && joined) {
      clearTimeout(staleTimer);
      staleTimer = undefined;
      setStatus("live");
      return;
    }
    if (!navigator.onLine) {
      setStatus("offline");
      return;
    }
    if (status !== "stale") {
      setStatus("reconnecting");
      staleTimer ??= setTimeout(() => {
        staleTimer = undefined;
        if (navigator.onLine && !joined) {
          setStatus("stale");
        }
      }, STALE_AFTER_MS);
    }
  };
  const changed = () => {
    changeTimer ??= setTimeout(() => {
      changeTimer = undefined;
      onChange();
    }, COALESCE_MS);
  };
  const backOnline = () => {
    update();
    changed();
  };

  const channel = supabase
    .channel(`clinic:${clinicId}`, { config: { private: true } })
    .on("broadcast", { event: "changed" }, changed);
  // A private channel is joined with the user's token, which the client reads from the session.
  void supabase.realtime.setAuth().then(() => {
    if (stopped) {
      return;
    }
    channel.subscribe((state) => {
      joined = state === "SUBSCRIBED";
      update();
      if (joined && !stopped) {
        changed();
      }
    });
  });
  recheck = backOnline;
  window.addEventListener("online", backOnline);
  window.addEventListener("offline", update);
  update();

  return () => {
    stopped = true;
    recheck = undefined;
    clearTimeout(staleTimer);
    clearTimeout(changeTimer);
    window.removeEventListener("online", backOnline);
    window.removeEventListener("offline", update);
    status = "reconnecting";
    void supabase.removeChannel(channel);
  };
}
