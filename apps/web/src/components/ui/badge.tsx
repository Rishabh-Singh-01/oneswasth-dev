import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-gutter-xs rounded-full px-gutter-md py-gutter-xs text-label-sm",
  {
    variants: {
      variant: {
        success: "bg-success-container text-on-success-container",
        warning: "bg-warning-container text-on-warning-container",
        error: "bg-error-container text-on-error-container",
        info: "bg-info-container text-on-info-container",
        neutral: "bg-surface-container-high text-on-surface-variant",
      },
      numeric: { true: "font-mono text-mono-sm tabular", false: "" },
    },
    defaultVariants: { variant: "neutral", numeric: false },
  },
);

const dotColor = {
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-error",
  info: "bg-info",
  neutral: "bg-outline",
} as const;

type BadgeProps = ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & {
    /** Leading status dot. */
    dot?: boolean;
  };

/** Read-only state indicator. Status colours are used only here and in Alert. */
export function Badge({ className, variant, numeric, dot, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant, numeric }), className)} {...props}>
      {dot ? (
        <span aria-hidden className={cn("size-2 rounded-full", dotColor[variant ?? "neutral"])} />
      ) : null}
      {children}
    </span>
  );
}
