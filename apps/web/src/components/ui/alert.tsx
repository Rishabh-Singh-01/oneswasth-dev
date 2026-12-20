import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Icon } from "./icon";

const alertVariants = cva(
  "flex flex-wrap items-center justify-between gap-gutter-md rounded-lg border border-outline-variant px-gutter-lg py-gutter-md text-body-md",
  {
    variants: {
      variant: {
        info: "bg-info-container text-on-info-container",
        success: "bg-success-container text-on-success-container",
        warning: "bg-warning-container text-on-warning-container",
        error: "bg-error-container text-on-error-container",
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
      <div className="flex min-w-0 flex-1 items-start gap-gutter-md">
        <Icon name={icons[variant ?? "info"]} className="shrink-0" />
        <div className="min-w-0 flex-1">
          {title ? <p className="font-label text-label-lg">{title}</p> : null}
          {children ? <div>{children}</div> : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
