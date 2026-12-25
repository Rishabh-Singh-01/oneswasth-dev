import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";
import { Icon } from "./icon";
import type { IconName } from "./icon-names";

/** Also for a link that looks like an icon button (`BackLink`). */
export const iconButtonVariants = cva(
  "inline-flex shrink-0 items-center justify-center rounded-lg transition-colors duration-state-change disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        ghost: "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface",
        secondary:
          "border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low",
      },
      size: { sm: "size-8", md: "size-10" },
    },
    defaultVariants: { variant: "ghost", size: "md" },
  },
);

type IconButtonProps = Omit<ComponentProps<"button">, "children" | "aria-label"> &
  VariantProps<typeof iconButtonVariants> & {
    /** Material Symbols name. */
    icon: IconName;
    /** Required: an icon-only control needs an accessible name. */
    label: string;
  };

export function IconButton({
  icon,
  label,
  variant,
  size,
  className,
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cn(iconButtonVariants({ variant, size }), className)}
      {...props}
    >
      <Icon name={icon} size={size === "sm" ? "md" : "lg"} />
    </button>
  );
}
