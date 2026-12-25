import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";
import { Icon } from "./icon";
import type { IconName } from "./icon-names";
import { Spinner } from "./spinner";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-gutter-sm whitespace-nowrap rounded-lg border border-transparent font-label text-label-lg transition-colors duration-state-change ease-state disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-primary text-on-primary shadow-primary hover:bg-primary-hover",
        secondary:
          "border-outline-variant bg-surface-container-lowest text-on-surface shadow-panel hover:border-surface-container-high hover:bg-surface-container-low",
        tonal: "bg-primary-container text-on-primary-container hover:brightness-95",
        ghost: "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface",
        /** Inline text action, e.g. "Forgot password?". */
        link: "h-auto border-0 px-0 text-primary underline-offset-4 hover:underline",
        danger:
          "border-outline-variant bg-surface-container-lowest text-error hover:border-error/30 hover:bg-error-container",
        "danger-ghost": "text-error hover:bg-error-container",
        destructive: "bg-error text-on-error shadow-primary hover:bg-error-hover",
      },
      size: {
        xs: "h-7 rounded-md px-2.5 text-label-sm",
        sm: "h-8.5 px-gutter-md",
        md: "h-10 px-gutter-lg",
        lg: "h-11 px-5 text-body-md font-medium",
      },
    },
    compoundVariants: [{ variant: "link", size: ["xs", "sm", "md", "lg"], class: "h-auto px-0" }],
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /** Material Symbols name rendered before the label. */
    leadingIcon?: IconName;
    /** Material Symbols name rendered after the label (e.g. `arrow_forward`). */
    trailingIcon?: IconName;
    /** A request is running: shows a spinner, disables the button (no double submit) and sets `aria-busy`. */
    loading?: boolean;
  };

export function Button({
  className,
  variant,
  size,
  asChild,
  leadingIcon,
  trailingIcon,
  loading = false,
  disabled,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  const iconSize = size === "xs" ? "sm" : "md";
  const lead = loading ? (
    <Spinner className="text-icon-md" />
  ) : (
    leadingIcon && <Icon name={leadingIcon} size={iconSize} />
  );
  return (
    <Comp
      className={cn(buttonVariants({ variant, size }), className)}
      {...(asChild ? {} : { type })}
      {...(loading ? { "aria-busy": true } : {})}
      disabled={asChild ? disabled : disabled || loading}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {lead}
          {children}
          {trailingIcon ? <Icon name={trailingIcon} size={iconSize} /> : null}
        </>
      )}
    </Comp>
  );
}
