import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";
import { controlVariants } from "./control";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(controlVariants({ size: null }), "min-h-24 py-gutter-sm", className)}
      {...props}
    />
  );
}
