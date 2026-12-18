import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Icon } from "../Icon";

const alertVariants = cva(
  "flex items-start gap-gutter-md rounded-base border p-gutter-lg text-body-md",
  {
    variants: {
      variant: {
        info: "border-info/30 bg-info-container text-on-info-container",
        success: "border-success/30 bg-success-container text-on-success-container",
        warning: "border-warning/30 bg-warning-container text-on-warning-container",
        error: "border-error/30 bg-error-container text-on-error-container",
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
} as const;

type AlertProps = Omit<ComponentProps<"div">, "title"> &
  VariantProps<typeof alertVariants> & {
    title?: ReactNode;
    /** Recovery action, e.g. a Retry or Refresh button. */
    action?: ReactNode;
  };

export function Alert({ className, variant, title, action, children, ...props }: AlertProps) {
  return (
    <div
      role={variant === "error" || variant === "warning" ? "alert" : "status"}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    >
      <Icon name={icons[variant ?? "info"]} />
      <div className="flex-1">
        {title ? <p className="text-title-md">{title}</p> : null}
        {children ? <div>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
