import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

const avatarVariants = cva(
  "inline-flex shrink-0 items-center justify-center rounded-full font-label",
  {
    variants: {
      size: {
        sm: "size-8 text-label-sm",
        md: "size-9 text-label-sm",
        lg: "size-10 text-label-lg",
        xl: "size-11 font-headline text-headline-md",
      },
      tone: {
        info: "bg-info-container text-primary",
        secondary: "bg-secondary-container text-on-secondary-container",
        neutral: "bg-surface-container text-on-surface-variant",
      },
    },
    defaultVariants: { size: "md", tone: "info" },
  },
);

/** First letters of the first and last word, upper-cased (`Ramesh Kumar` → `RK`). */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = [words[0], words.length > 1 ? words[words.length - 1] : undefined].map(
    (w) => Array.from(w ?? "")[0] ?? "",
  );
  return letters.join("").toUpperCase();
}

type AvatarProps = Omit<ComponentProps<"span">, "children"> &
  VariantProps<typeof avatarVariants> & { name: string };

/** Initials avatar. Decorative: the name is always shown next to it. */
export function Avatar({ name, size, tone, className, ...props }: AvatarProps) {
  return (
    <span aria-hidden="true" className={cn(avatarVariants({ size, tone }), className)} {...props}>
      {initialsOf(name)}
    </span>
  );
}
