import Link from "next/link";

import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

/** Page with a folded corner and a trail of three ruled lines. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 24"
      aria-hidden
      className={cn("h-5 w-auto shrink-0", className)}
      fill="none"
    >
      <path
        d="M2.75 1.75h9.5l5 5v15.5h-14.5z"
        className="fill-surface-raised stroke-ink"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M12.25 1.75v5h5"
        className="stroke-ink"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M6 12h8" className="stroke-accent/40" strokeWidth="3.5" />
      <path
        d="M6 12h8M6 15.5h8M6 19h5"
        className="stroke-ink"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        "inline-flex items-center gap-2 rounded-sm text-[17px] font-semibold tracking-[-0.01em] text-ink",
        className,
      )}
    >
      <LogoMark />
      {site.name}
    </Link>
  );
}
