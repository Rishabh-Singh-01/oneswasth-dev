import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

/** A pulsing placeholder block for content that is loading. Decorative; give the group a status. */
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-lg bg-surface-container-low", className)}
      {...props}
    />
  );
}
