import { Slot, Slottable } from "@radix-ui/react-slot";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";
import { Avatar } from "../ui/avatar";

type UserBlockProps = ComponentProps<"div"> & {
  name: string;
  subtitle?: string;
  /** Render the single child (e.g. a `NavLink` to the profile) as the block. */
  asChild?: boolean;
};

/** Avatar, name and a subtitle (role or clinic). Optionally a link. */
export function UserBlock({
  name,
  subtitle,
  asChild,
  className,
  children,
  ...props
}: UserBlockProps) {
  const Comp = asChild ? Slot : "div";
  return (
    <Comp
      className={cn(
        "flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-gutter-sm hover:bg-surface-container-low",
        className,
      )}
      {...props}
    >
      <Avatar name={name} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-title text-title-sm text-on-surface">{name}</span>
        {subtitle ? (
          <span className="block truncate text-body-sm text-on-surface-variant">{subtitle}</span>
        ) : null}
      </span>
      <Slottable>{children}</Slottable>
    </Comp>
  );
}
