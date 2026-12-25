import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Icon } from "./icon";

/** The dark message bar, with at most one text action. `Toaster` places and times it. */
export function ToastBar({
  tone = "done",
  action,
  children,
}: {
  tone?: "done" | "error";
  action?: { label: string; onClick: () => void } | undefined;
  children: ReactNode;
}) {
  return (
    <div className="plane-dark pointer-events-auto flex min-h-11 max-w-lg items-center gap-gutter-md rounded-lg px-gutter-lg py-gutter-sm text-body-md shadow-float">
      <Icon
        name={tone === "error" ? "error" : "check_circle"}
        size="md"
        className={cn(
          "shrink-0",
          tone === "error" ? "text-warning-container-strong" : "text-success",
        )}
      />
      <p className="min-w-0 flex-1 wrap-break-word">{children}</p>
      {action ? (
        <button
          type="button"
          onClick={action.onClick}
          className="shrink-0 rounded-md px-gutter-sm py-gutter-xs font-label text-label-lg text-primary hover:bg-surface-container"
        >
          {action.label}
        </button>
      ) : null}
    </div>
  );
}
