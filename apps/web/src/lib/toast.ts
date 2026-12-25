import { useSyncExternalStore } from "react";

export type Toast = {
  id: number;
  message: string;
  /** `error`: something was not done. */
  tone: "done" | "error";
  /** One text action, e.g. Undo. */
  action?: { label: string; run: () => void };
};

let current: Toast | null = null;
let lastId = 0;
const listeners = new Set<() => void>();

function set(next: Toast | null) {
  current = next;
  for (const listener of listeners) {
    listener();
  }
}

/** Shows a short message at the bottom of the screen, in place of the one before it. */
export function showToast(toast: Omit<Toast, "id" | "tone"> & { tone?: Toast["tone"] }): void {
  lastId += 1;
  set({ tone: "done", ...toast, id: lastId });
}

/** Closes the message, or only the one with this id. */
export function hideToast(id?: number): void {
  if (current && (id === undefined || current.id === id)) {
    set(null);
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useToast = (): Toast | null => useSyncExternalStore(subscribe, () => current);
