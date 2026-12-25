import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

const avatarVariants = cva(
  "inline-flex shrink-0 items-center justify-center rounded-full font-label font-semibold",
  {
    variants: {
      size: {
        sm: "size-7 text-eyebrow tracking-normal",
        md: "size-8 text-label-sm font-semibold",
        lg: "size-10 text-body-md font-semibold",
        xl: "size-14 text-cmd-name font-semibold",
      },
      tone: {
        solid: "bg-monogram text-on-monogram",
        /** For a deactivated person, and for the many people of a list. */
        soft: "bg-surface-container text-on-surface-variant",
        /** On a tinted band. */
        outline: "bg-surface-container-lowest text-primary ring-2 ring-primary/25 ring-inset",
      },
    },
    defaultVariants: { size: "md", tone: "solid" },
  },
);

/** A leading "Dr", "Dr." or "डॉ." is a title, not part of the name. */
const HONORIFIC = /^\s*(?:(?:dr|डॉ)\.|(?:dr|डॉ)(?=\s))\s*/iu;

/** First letters of the first and last word, upper-cased (`Dr. Ananya Rao` → `AR`). */
export function initialsOf(name: string): string {
  const words = name.replace(HONORIFIC, "").trim().split(/\s+/).filter(Boolean);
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
