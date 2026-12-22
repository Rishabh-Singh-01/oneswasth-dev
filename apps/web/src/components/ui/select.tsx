import type { VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";
import { controlVariants } from "./control";
import { Icon } from "./icon";

type SelectProps = Omit<ComponentProps<"select">, "size"> & VariantProps<typeof controlVariants>;

/** Native `<select>` with the shared control look and a chevron. */
export function Select({ className, size, tabular, children, ...props }: SelectProps) {
  return (
    <div className="relative">
      <select
        className={cn(controlVariants({ size, tabular }), "appearance-none pr-10", className)}
        {...props}
      >
        {children}
      </select>
      <Icon
        name="expand_more"
        className="pointer-events-none absolute inset-y-0 right-gutter-md flex items-center text-on-surface-variant"
      />
    </div>
  );
}
