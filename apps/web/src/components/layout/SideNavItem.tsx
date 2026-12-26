import { Slot, Slottable } from "@radix-ui/react-slot";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";
import { CountBadge } from "../ui/count-badge";
import { Icon } from "../ui/icon";
import type { IconName } from "../ui/icon-names";

type SideNavItemProps = ComponentProps<"a"> & {
  /** Render the single child (e.g. a router `NavLink`) as the item; it receives the styling, icon and count. */
  asChild?: boolean;
  icon: IconName;
  count?: number | undefined;
  countVariant?: "rail" | "warning";
};

export function SideNavItem({
  asChild,
  icon,
  count,
  countVariant = "rail",
  className,
  children,
  ...props
}: SideNavItemProps) {
  const Comp = asChild ? Slot : "a";
  return (
    <Comp
      className={cn(
        "flex h-10 items-center gap-gutter-md rounded-lg px-gutter-md font-label text-label-lg text-on-surface-variant transition-colors duration-state-change hover:bg-surface-container-low hover:text-on-surface aria-[current=page]:bg-secondary-container aria-[current=page]:text-on-secondary-container",
        className,
      )}
      {...props}
    >
      <Icon name={icon} />
      <Slottable>{children}</Slottable>
      {count === undefined ? null : (
        <CountBadge count={count} variant={countVariant} className="ml-auto" />
      )}
    </Comp>
  );
}
