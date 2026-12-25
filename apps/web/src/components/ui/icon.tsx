import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";
import type { IconName } from "./icon-names";

const iconVariants = cva("material-symbols-outlined select-none leading-none", {
  variants: {
    size: {
      sm: "text-icon-sm",
      md: "text-icon-md",
      lg: "text-icon-lg",
      xl: "text-icon-xl",
      "2xl": "text-icon-2xl",
    },
  },
  defaultVariants: { size: "lg" },
});

type IconProps = Omit<ComponentProps<"span">, "children"> &
  VariantProps<typeof iconVariants> & {
    /** From `ICONS` in `icon-names.ts`, e.g. "refresh". */
    name: IconName;
    /** Provide a label only when the icon carries meaning on its own; otherwise it is hidden from AT. */
    label?: string;
  };

export function Icon({ name, label, size, className, ...rest }: IconProps) {
  const classes = cn(iconVariants({ size }), className);
  if (label) {
    return (
      <span role="img" aria-label={label} className={classes} {...rest}>
        {name}
      </span>
    );
  }
  return (
    <span aria-hidden="true" className={classes} {...rest}>
      {name}
    </span>
  );
}
