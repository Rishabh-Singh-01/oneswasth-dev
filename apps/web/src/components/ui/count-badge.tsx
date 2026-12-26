import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

const countBadgeVariants = cva(
  "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-label-sm tabular",
  {
    variants: {
      variant: {
        primary: "bg-primary-container text-on-primary-container",
        warning: "bg-warning-container text-on-warning-container",
        neutral: "bg-surface-container text-on-surface-variant",
        /** On the dark rail: indigo on the current page, quiet on the others. */
        rail: "bg-surface-container-high text-on-surface in-aria-[current=page]:bg-secondary in-aria-[current=page]:text-on-secondary",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

type CountBadgeProps = Omit<ComponentProps<"span">, "children"> &
  VariantProps<typeof countBadgeVariants> & {
    /** A number, or a number with its word ("1 due"). */
    count: number | string;
    /** Accessible name when the number alone is unclear, e.g. "3 waiting". */
    label?: string;
    /** Hide from assistive tech when a sibling already announces the count. */
    decorative?: boolean;
  };

/** Numeric count (tabs, rail items). Distinct from the status pill `Badge`. */
export function CountBadge({
  count,
  label,
  decorative,
  variant,
  className,
  ...props
}: CountBadgeProps) {
  const named = label ? { role: "img", "aria-label": label } : {};
  const a11y = decorative ? { "aria-hidden": true as const } : named;
  return (
    <span className={cn(countBadgeVariants({ variant }), className)} {...a11y} {...props}>
      {count}
    </span>
  );
}
