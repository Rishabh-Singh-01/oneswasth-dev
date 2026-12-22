import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Icon } from "./icon";

const alertVariants = cva(
  "flex flex-wrap items-center justify-between gap-gutter-md rounded-lg border px-gutter-lg py-gutter-md text-body-md",
  {
    variants: {
      variant: {
        info: "border-info/20 bg-info-container text-on-info-container",
        success: "border-success/20 bg-success-container text-on-success-container",
        warning: "border-warning/20 bg-warning-container text-on-warning-container",
        error: "border-error/20 bg-error-container text-on-error-container",
        /** The setup progress banner: a soft blue wash with ordinary text. */
        progress: "border-outline-variant bg-info-container/45 text-on-surface",
      },
    },
    defaultVariants: { variant: "info" },
  },
);

const icons = {
  info: "info",
  success: "check_circle",
  warning: "warning",
  error: "error",
  progress: "pending_actions",
} as const;

const iconTone = {
  info: "text-info",
  success: "text-success",
  warning: "text-warning",
  error: "text-error",
  progress: "text-primary",
} as const;

type AlertProps = Omit<ComponentProps<"div">, "title"> &
  VariantProps<typeof alertVariants> & {
    title?: ReactNode;
    /** Replaces the variant's icon. */
    icon?: string;
    /** Recovery action, e.g. a Retry or Refresh button. */
    action?: ReactNode;
  };

export function Alert({ className, variant, title, icon, action, children, ...props }: AlertProps) {
  return (
    <div
      role={variant === "error" || variant === "warning" ? "alert" : "status"}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    >
      <div className="flex min-w-0 flex-1 items-start gap-gutter-md">
        <Icon
          name={icon ?? icons[variant ?? "info"]}
          className={cn("shrink-0", iconTone[variant ?? "info"])}
        />
        <div className="min-w-0 flex-1">
          {title ? <p className="font-semibold">{title}</p> : null}
          {children ? <div>{children}</div> : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
