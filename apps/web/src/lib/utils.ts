import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/** Type-scale and icon-size tokens from `styles/tokens.css` (`--text-*`). */
const FONT_SIZES = [
  "display",
  "headline-lg",
  "headline-md",
  "title-md",
  "body-md",
  "body-sm",
  "label-lg",
  "label-sm",
  "mono-sm",
  "icon-sm",
  "icon-md",
  "icon-lg",
  "icon-xl",
  "icon-2xl",
];

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: FONT_SIZES }],
    },
  },
});

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
