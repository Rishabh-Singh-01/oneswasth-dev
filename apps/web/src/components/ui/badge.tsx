import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";
import { Icon } from "./icon";

const badgeVariants = cva(
  "inline-flex items-center gap-gutter-xs rounded-full px-gutter-sm py-gutter-xs font-label text-label-sm",
  {
    variants: {
      variant: {
        success: "bg-success-container text-on-success-container",
        warning: "bg-warning-container text-on-warning-container",
        error: "bg-error-container text-on-error-container",
        info: "bg-info-container text-on-info-container",
        secondary: "bg-secondary-container text-on-secondary-container",
        neutral: "bg-surface-container-high text-on-surface-variant",
      },
    },
    defaultVariants: { variant: "neutral" },
  },
);

const dotColor = {
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-error",
  info: "bg-info",
  secondary: "bg-secondary",
  neutral: "bg-outline",
} as const;

type BadgeProps = ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & {
    /** Leading status dot. */
    dot?: boolean;
    /** Leading Material Symbols icon (use instead of `dot`). */
    icon?: string;
  };

/** Read-only status pill. Status colours are used only here, in CountBadge and in Alert. */
export function Badge({ className, variant, dot, icon, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot ? (
        <span aria-hidden className={cn("size-2 rounded-full", dotColor[variant ?? "neutral"])} />
      ) : null}
      {icon ? <Icon name={icon} size="sm" /> : null}
      {children}
    </span>
  );
}
