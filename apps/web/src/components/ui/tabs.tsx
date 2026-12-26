import { Slot, Slottable } from "@radix-ui/react-slot";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";
import { CountBadge } from "./count-badge";

/**
 * Underline tab bar. Tabs are links (URL-driven state): render `TabItem asChild` around a `Link`.
 * It draws no baseline: it sits on the bottom edge of the `CommandBar`.
 */
export function Tabs({ className, ...props }: ComponentProps<"nav">) {
  return <nav className={cn("flex gap-gutter-xl overflow-x-auto", className)} {...props} />;
}

type TabItemProps = ComponentProps<"a"> & {
  asChild?: boolean;
  /** Marks the current tab (`aria-current="page"`). A `NavLink` sets this itself. */
  active?: boolean;
  /** A number, or a number with its word ("1 due"). */
  count?: number | string;
  /** `warning` when the number counts problems. */
  countTone?: "default" | "warning";
  /** Set while the tab holds unsaved edits: an amber dot, read out as this text. */
  dirtyLabel?: string | undefined;
};

export function TabItem({
  asChild,
  active,
  count,
  countTone = "default",
  dirtyLabel,
  className,
  children,
  ...props
}: TabItemProps) {
  const Comp = asChild ? Slot : "a";
  const tone = active ? "primary" : "neutral";
  return (
    <Comp
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent pt-2.5 pb-gutter-md font-label text-label-lg text-on-surface-variant transition-colors duration-state-change hover:text-on-surface aria-[current=page]:border-primary aria-[current=page]:text-on-surface",
        className,
      )}
      {...props}
    >
      <Slottable>{children}</Slottable>
      {dirtyLabel ? (
        <span className="size-1.5 rounded-full bg-warning">
          <span className="sr-only">{dirtyLabel}</span>
        </span>
      ) : null}
      {count === undefined ? null : (
        <CountBadge count={count} variant={countTone === "warning" ? "warning" : tone} />
      )}
    </Comp>
  );
}
