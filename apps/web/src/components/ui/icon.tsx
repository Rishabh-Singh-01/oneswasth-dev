import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

type IconProps = Omit<ComponentProps<"span">, "children"> & {
  /** Material Symbols ligature name, e.g. "refresh". */
  name: string;
  /** Provide a label only when the icon carries meaning on its own; otherwise it is hidden from AT. */
  label?: string;
};

const base = "material-symbols-outlined select-none text-[20px] leading-none";

export function Icon({ name, label, className, ...rest }: IconProps) {
  if (label) {
    return (
      <span role="img" aria-label={label} className={cn(base, className)} {...rest}>
        {name}
      </span>
    );
  }
  return (
    <span aria-hidden="true" className={cn(base, className)} {...rest}>
      {name}
    </span>
  );
}
