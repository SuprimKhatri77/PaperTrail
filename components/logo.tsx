import Link from "next/link";

import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * The mark, kept from when the site was PaperTrail: a page with a folded
 * corner whose stem makes a P. The first ruled line is highlighted (the
 * landing's marker yellow), the second is cut out so the mark sits on any
 * background. Drawn in `currentColor`.
 * Same geometry as app/icon.svg and the tile icons (app/favicon.ico,
 * app/apple-icon.png, public/icon-*.png), on a 32 grid cropped to the shape.
 */
export const logoPaths = {
  body: "M6 3h13v7h7v11H14v8H6z M10 15h12v2H10z",
  fold: "M19 3l7 7h-7z",
  highlight: "M10 9h7v3h-7z",
} as const;

export const logoHighlight = "#ecef5a";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="6 3 20 26" aria-hidden className={cn("h-5 w-auto shrink-0", className)}>
      <path d={logoPaths.body} fill="currentColor" fillRule="evenodd" />
      <path d={logoPaths.fold} fill="currentColor" opacity={0.45} />
      <path d={logoPaths.highlight} fill={logoHighlight} />
    </svg>
  );
}

/** The mark alone, linking home; the name is its accessible label. */
export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" aria-label={`${site.name}, home`} className={cn("inline-flex items-center text-ink", className)}>
      <LogoMark className="h-[22px]" />
    </Link>
  );
}
