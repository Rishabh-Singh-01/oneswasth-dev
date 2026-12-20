import { cn } from "../../lib/utils";
import { Icon } from "./icon";

/** Indeterminate spinner. Decorative: pair it with visible or sr-only loading text. */
export function Spinner({ className }: { className?: string }) {
  return <Icon name="progress_activity" className={cn("animate-spin", className)} />;
}
