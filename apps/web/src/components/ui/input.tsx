import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";
import { controlVariants } from "./control";

const adornedVariants = cva(
  "flex w-full items-center gap-gutter-sm rounded-lg border border-outline-variant bg-surface-container-low/40 px-gutter-md text-on-surface transition-colors duration-state-change hover:border-outline focus-within:border-primary focus-within:bg-surface-container-lowest focus-within:ring-2 focus-within:ring-primary/20 has-[input[aria-invalid=true]]:border-error has-[input:disabled]:opacity-50",
  {
    variants: { size: { md: "h-10", lg: "h-12" } },
    defaultVariants: { size: "md" },
  },
);

type InputProps = Omit<ComponentProps<"input">, "size"> &
  VariantProps<typeof controlVariants> & {
    /** Icon or text (e.g. a `+91` prefix) shown inside the field, before the value. */
    leading?: ReactNode;
    /** Action or icon shown inside the field, after the value (e.g. a show/hide button). */
    trailing?: ReactNode;
  };

export function Input({ className, size, mono, leading, trailing, ...props }: InputProps) {
  if (!leading && !trailing) {
    return <input className={cn(controlVariants({ size, mono }), className)} {...props} />;
  }
  return (
    <div className={cn(adornedVariants({ size }), className)}>
      {leading ? (
        <span className="flex shrink-0 items-center text-on-surface-variant">{leading}</span>
      ) : null}
      <input
        className={cn(
          "h-full min-w-0 flex-1 bg-transparent text-body-md placeholder:text-outline focus:outline-none",
          mono && "font-mono tabular",
        )}
        {...props}
      />
      {trailing ? (
        <span className="flex shrink-0 items-center text-on-surface-variant">{trailing}</span>
      ) : null}
    </div>
  );
}
