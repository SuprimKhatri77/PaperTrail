import type { Route } from "next";
import Link from "next/link";

import { cn } from "@/lib/utils";

export type Crumb = { label: string; href?: string };

/**
 * Slash-separated trail. `className` replaces the default bottom margin.
 * With `compact`, only the last two crumbs show below sm (for top bars).
 */
export function Breadcrumbs({
  items,
  className = "mb-4",
  compact = false,
}: {
  items: Crumb[];
  className?: string;
  compact?: boolean;
}) {
  return (
    <nav aria-label="Breadcrumb" className={cn("min-w-0", className)}>
      <ol
        className={cn(
          "flex min-w-0 items-center gap-1.5 text-[13px] text-ink-muted",
          compact
            ? "flex-nowrap max-sm:[&>li:not(:nth-last-child(-n+2))]:hidden max-sm:[&>li:nth-last-child(2)>span[aria-hidden]]:hidden"
            : "flex-wrap",
        )}
      >
        {items.map((item, index) => (
          <li key={`${item.label}-${index}`} className="inline-flex min-w-0 items-center gap-1.5">
            {index > 0 ? (
              <span aria-hidden className="text-line-strong">
                /
              </span>
            ) : null}
            {item.href ? (
              <Link href={item.href as Route} className="truncate transition-colors hover:text-ink">
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="truncate font-medium text-ink">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
