import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";
import { Icon } from "./icon";
import { Spinner } from "./spinner";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-gutter-sm whitespace-nowrap rounded-lg font-label text-label-lg transition-colors duration-state-change ease-state disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-primary text-on-primary shadow-primary hover:bg-primary-hover",
        secondary:
          "border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low",
        tonal: "bg-surface-container-low text-on-surface hover:bg-surface-container",
        ghost: "text-primary hover:bg-info-container",
        danger:
          "border border-outline-variant bg-surface-container-lowest text-error hover:bg-error-container/30",
        destructive: "bg-error text-on-error hover:opacity-90",
      },
      size: {
        sm: "h-8 px-gutter-md",
        md: "h-10 px-gutter-lg",
        lg: "h-11 px-gutter-xl",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /** Material Symbols name rendered before the label. */
    leadingIcon?: string;
    /** Material Symbols name rendered after the label (e.g. `arrow_forward`). */
    trailingIcon?: string;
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
  const lead = loading ? <Spinner /> : leadingIcon && <Icon name={leadingIcon} />;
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
          {trailingIcon ? <Icon name={trailingIcon} /> : null}
        </>
      )}
    </Comp>
  );
}
