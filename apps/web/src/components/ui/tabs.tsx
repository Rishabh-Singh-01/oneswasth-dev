import { Slot } from "@radix-ui/react-slot";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";
import { CountBadge } from "./count-badge";

/** Underline tab bar. Tabs are links (URL-driven state): render `TabItem asChild` around a `NavLink`. */
export function Tabs({ className, ...props }: ComponentProps<"nav">) {
  return (
    <nav
      className={cn("flex gap-gutter-xl border-b border-outline-variant", className)}
      {...props}
    />
  );
}

type TabItemProps = ComponentProps<"a"> & {
  asChild?: boolean;
  /** Marks the current tab (`aria-current="page"`). A `NavLink` sets this itself. */
  active?: boolean;
  count?: number;
};

export function TabItem({ asChild, active, count, className, children, ...props }: TabItemProps) {
  const Comp = asChild ? Slot : "a";
  return (
    <Comp
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex items-center gap-gutter-sm whitespace-nowrap border-b-2 border-transparent py-gutter-md font-label text-label-lg text-on-surface-variant transition-colors duration-state-change hover:text-on-surface aria-[current=page]:border-primary aria-[current=page]:text-primary",
        className,
      )}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {children}
          {count === undefined ? null : <CountBadge count={count} />}
        </>
      )}
    </Comp>
  );
}
