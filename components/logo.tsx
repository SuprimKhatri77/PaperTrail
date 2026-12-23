import Link from "next/link";

import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * The mark: two eyes peeking over a question paper, looking down at it
 * ("herne hora?", shall we look?). The paper keeps the old mark's folded
 * corner and has two ruled lines cut out, so it sits on any background. The
 * rims, the paper and the fold are drawn in `currentColor`; the eyes are the
 * landing's marker yellow and the pupils always ink, so they read on dark too.
 * Same geometry as app/icon.svg and the tile icons (app/favicon.ico,
 * app/apple-icon.png, public/icon-*.png, the maskable one with more room
 * around it), on a 32 grid cropped to the shape.
 */
export const logoViewBox = "4 5 24 24";

/** Two circles per path: the left eye's, then the right one's. */
export const logoPaths = {
  rims: "M5.3 10.5a5.2 5.2 0 1 0 10.4 0a5.2 5.2 0 1 0 -10.4 0Z M16.3 10.5a5.2 5.2 0 1 0 10.4 0a5.2 5.2 0 1 0 -10.4 0Z",
  eyes: "M6.9 10.5a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0Z M17.9 10.5a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0Z",
  pupils: "M9.6 12a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0Z M20.6 12a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0Z",
  paper: "M4 14H24L28 18V29H4Z M8 19h16v2H8z M8 23.5h11v2H8z",
  fold: "M24 14L28 18H24Z",
} as const;

export const logoHighlight = "#ecef5a";
/** The pupils' colour on every background. */
export const logoPupil = "#18181b";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox={logoViewBox} aria-hidden className={cn("h-5 w-auto shrink-0", className)}>
      <path d={logoPaths.rims} fill="currentColor" />
      <path d={logoPaths.eyes} fill={logoHighlight} />
      <path d={logoPaths.pupils} fill={logoPupil} />
      <path d={logoPaths.paper} fill="currentColor" fillRule="evenodd" />
      <path d={logoPaths.fold} fill="currentColor" opacity={0.45} />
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
