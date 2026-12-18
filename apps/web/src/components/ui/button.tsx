import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";
import { Icon } from "../Icon";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-gutter-sm whitespace-nowrap rounded-base text-label-lg font-body transition-colors duration-(--duration-state) ease-state disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-primary text-on-primary hover:bg-primary-container",
        secondary:
          "border border-outline-variant bg-surface-container-lowest text-primary hover:bg-surface-container-low",
        ghost: "text-primary hover:bg-surface-container",
        destructive: "bg-error text-on-error hover:opacity-90",
      },
      size: {
        md: "h-10 px-gutter-lg",
        sm: "h-8 px-gutter-md",
        icon: "size-10",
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
  };

export function Button({
  className,
  variant,
  size,
  asChild,
  leadingIcon,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={cn(buttonVariants({ variant, size }), className)}
      {...(asChild ? {} : { type })}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {leadingIcon ? <Icon name={leadingIcon} /> : null}
          {children}
        </>
      )}
    </Comp>
  );
}

export { buttonVariants };
