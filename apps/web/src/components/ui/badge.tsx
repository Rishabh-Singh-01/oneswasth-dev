import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";
import { Icon } from "./icon";
import type { IconName } from "./icon-names";

const badgeVariants = cva(
  "inline-flex h-5.5 items-center gap-1.5 whitespace-nowrap rounded-full px-gutter-sm font-label text-label-sm",
  {
    variants: {
      variant: {
        success: "bg-success-container text-on-success-container",
        warning: "bg-warning-container text-on-warning-container",
        error: "bg-error-container text-on-error-container",
        info: "bg-info-container text-on-info-container",
        secondary: "bg-secondary-container text-on-secondary-container",
        neutral: "bg-surface-container text-on-surface-variant",
        outline:
          "border border-outline-variant bg-surface-container-lowest text-on-surface-variant",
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
  outline: "bg-outline",
} as const;

type BadgeProps = ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & {
    /** Leading status dot. */
    dot?: boolean;
    /** Leading Material Symbols icon (use instead of `dot`). */
    icon?: IconName;
  };

/** Read-only status pill. Status colours are used only here, in CountBadge and in Alert. */
export function Badge({ className, variant, dot, icon, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot ? (
        <span aria-hidden className={cn("size-1.5 rounded-full", dotColor[variant ?? "neutral"])} />
      ) : null}
      {icon ? <Icon name={icon} size="sm" /> : null}
      {children}
    </span>
  );
}
