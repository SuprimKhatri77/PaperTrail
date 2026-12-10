import { extendTailwindMerge } from "tailwind-merge";

type ClassValue = string | false | null | undefined;

// tailwind-merge knows Tailwind's defaults; these are the theme's own names
// (app/globals.css @theme) that it would otherwise not recognise.
const merge = extendTailwindMerge({
  extend: {
    theme: {
      shadow: ["float"],
      ease: ["drawer"],
      animate: [
        "fade",
        "shimmer",
        "scrim-in",
        "scrim-out",
        "drawer-in-left",
        "drawer-out-left",
        "drawer-in-right",
        "drawer-out-right",
      ],
    },
  },
});

/**
 * Joins class names, skipping falsy values. When two classes set the same
 * property (a component's `h-8` and an override's `h-7`), the later one wins.
 */
export function cn(...classes: ClassValue[]) {
  return merge(classes.filter(Boolean).join(" "));
}
