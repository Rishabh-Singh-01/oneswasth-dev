import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";
import { controlVariants } from "./control";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea className={cn(controlVariants(), "h-auto min-h-24 py-2.5", className)} {...props} />
  );
}
