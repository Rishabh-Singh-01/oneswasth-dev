import type { RealtimeChannel, RealtimeClient } from "@supabase/realtime-js";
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
let join: (() => void) | undefined;

/** Joins the live channel if an earlier attempt failed. A dropped channel rejoins by itself. */
export const rejoin = () => join?.();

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

/** No network: nothing can be saved, so nothing that saves is offered. */
export const useOffline = (): boolean => useLiveStatus() === "offline";

/**
 * Runs `subscribe` once the live client is loaded and has the user's token (from the session), which
 * a private channel is joined with. If either fails the screen turns stale, and calling the function
 * tries again.
 */
function onceAuthorized(subscribe: (realtime: RealtimeClient) => void): () => void {
  let started = false;
  const attempt = async () => {
    if (started) {
      return;
    }
    started = true;
    let realtime: RealtimeClient;
    try {
      realtime = await getSupabase().loadRealtime();
      await realtime.setAuth();
    } catch {
      started = false;
      return;
    }
    subscribe(realtime);
  };
  return () => void attempt();
}

/**
 * Listens to the clinic's signals until the returned function is called. `onChange` runs after a
 * signal, and each time the connection is back, because signals sent meanwhile are lost.
 */
export function startLiveUpdates(clinicId: string, onChange: () => void): () => void {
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
    rejoin();
    update();
    changed();
  };

  let leave: (() => void) | undefined;
  join = onceAuthorized((realtime) => {
    if (stopped) {
      return;
    }
    const channel: RealtimeChannel = realtime
      .channel(`clinic:${clinicId}`, { config: { private: true } })
      .on("broadcast", { event: "changed" }, changed);
    leave = () => void realtime.removeChannel(channel);
    channel.subscribe((state) => {
      joined = state === "SUBSCRIBED";
      update();
      if (joined && !stopped) {
        changed();
      }
    });
  });
  join();
  recheck = backOnline;
  window.addEventListener("online", backOnline);
  window.addEventListener("offline", update);
  update();

  return () => {
    stopped = true;
    recheck = undefined;
    join = undefined;
    clearTimeout(staleTimer);
    clearTimeout(changeTimer);
    window.removeEventListener("online", backOnline);
    window.removeEventListener("offline", update);
    status = "reconnecting";
    leave?.();
  };
}
