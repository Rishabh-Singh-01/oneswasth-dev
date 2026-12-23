import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

/** An on/off switch: a native checkbox with the switch role. Name it with `aria-label` or a label. */
export function Switch({ className, ...props }: Omit<ComponentProps<"input">, "type" | "role">) {
  return (
    <input
      type="checkbox"
      // biome-ignore lint/a11y/useAriaPropsForRole: a native checkbox already exposes checked
      role="switch"
      className={cn(
        "relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-surface-container-highest transition-colors duration-state-change after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-surface-container-lowest after:transition-transform checked:bg-primary checked:after:translate-x-4 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
