import { useEffect } from "react";
import { hideToast, useToast } from "../lib/toast";
import { ToastBar } from "./ui/toast";

const SHOW_MS = { done: 6000, error: 10_000 } as const;

/** Where `showToast` messages appear. Mounted once, in the signed-in frame. */
export function Toaster() {
  const toast = useToast();
  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => hideToast(toast.id), SHOW_MS[toast.tone]);
    return () => clearTimeout(timer);
  }, [toast]);
  // A message can name a patient: it must not outlive the session.
  useEffect(() => () => hideToast(), []);
  const action = toast?.action;
  return (
    <div
      role={toast?.tone === "error" ? "alert" : "status"}
      className="pointer-events-none fixed inset-x-gutter-lg bottom-gutter-xl z-40 flex justify-center"
    >
      {toast ? (
        <ToastBar
          key={toast.id}
          tone={toast.tone}
          action={
            action && {
              label: action.label,
              onClick: () => {
                hideToast(toast.id);
                action.run();
              },
            }
          }
        >
          {toast.message}
        </ToastBar>
      ) : null}
    </div>
  );
}
