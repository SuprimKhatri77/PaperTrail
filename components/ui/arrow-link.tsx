import { ArrowLeft, ArrowRight, ArrowUpRight } from "@phosphor-icons/react/ssr";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const arrows = { right: ArrowRight, left: ArrowLeft, out: ArrowUpRight };
const nudge = {
  right: "group-hover:translate-x-1",
  left: "group-hover:-translate-x-1",
  out: "group-hover:translate-x-0.5 group-hover:-translate-y-0.5",
};

/**
 * A text link with an arrow, instead of a boxed button: the label is
 * underlined, and on hover the underline fades while the arrow nudges the way
 * it points.
 */
export function ArrowLink({
  href,
  direction = "right",
  prefetch,
  className,
  children,
}: {
  href: Route;
  /** Which way the arrow points; "left" puts it before the label. */
  direction?: keyof typeof arrows;
  /** False for a link Next mustn't prefetch (a writer link with a query, see writerHref). */
  prefetch?: false;
  className?: string;
  children: ReactNode;
}) {
  const Arrow = arrows[direction];
  const arrow = (
    <Arrow
      size={13}
      aria-hidden
      className={cn("shrink-0 transition-transform duration-200 ease-out", nudge[direction])}
    />
  );
  return (
    <Link
      href={href}
      prefetch={prefetch}
      className={cn(
        "group inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap text-ink",
        className,
      )}
    >
      {direction === "left" ? arrow : null}
      <span className="underline decoration-ink/35 underline-offset-4 transition-[text-decoration-color] duration-200 group-hover:decoration-transparent">
        {children}
      </span>
      {direction === "left" ? null : arrow}
    </Link>
  );
}
