import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/ssr";
import type { Route } from "next";
import Link from "next/link";

import { listHref, PAGE_SIZE, pageCount, type SearchParams } from "@/lib/list-params";
import { cn } from "@/lib/utils";

/**
 * "26–50 of 230" and previous / next links under a server-paginated list.
 * Plain links: they work without JavaScript and keep every other filter.
 * Renders nothing when everything fits on one page.
 */
export function Pagination({
  pathname,
  params,
  page,
  total,
  pageSize = PAGE_SIZE,
  className,
}: {
  pathname: string;
  params: SearchParams;
  page: number;
  total: number;
  pageSize?: number;
  className?: string;
}) {
  const pages = pageCount(total, pageSize);
  if (pages <= 1 && page <= 1) return null;
  const from = Math.min((page - 1) * pageSize + 1, total);
  const to = Math.min(page * pageSize, total);
  const href = (target: number) => listHref(pathname, params, { page: target }) as Route;
  const numbers = pageWindow(page, pages);

  return (
    <nav
      aria-label="Pages"
      className={cn("flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3", className)}
    >
      <p className="tabular font-mono text-[11px] text-ink-muted">
        {total === 0 ? "0" : `${from.toLocaleString("en")}–${to.toLocaleString("en")}`} of {total.toLocaleString("en")}
      </p>
      <div className="flex items-center gap-1 text-[13px]">
        <PageStep href={page > 1 ? href(page - 1) : null} direction="previous" />
        <ol className="hidden items-center sm:flex">
          {numbers.map((number, index) =>
            number === null ? (
              <li key={`gap-${index}`} aria-hidden className="px-1.5 font-mono text-[11px] text-ink-faint">
                …
              </li>
            ) : (
              <li key={number}>
                <Link
                  href={href(number)}
                  aria-current={number === page ? "page" : undefined}
                  className={cn(
                    "tabular flex h-7 min-w-7 items-center justify-center px-1.5 font-mono text-[11px] transition-colors",
                    number === page
                      ? "text-ink underline decoration-ink underline-offset-4"
                      : "text-ink-muted hover:text-ink",
                  )}
                >
                  {number}
                </Link>
              </li>
            ),
          )}
        </ol>
        <PageStep href={page < pages ? href(page + 1) : null} direction="next" />
      </div>
    </nav>
  );
}

function PageStep({ href, direction }: { href: Route | null; direction: "previous" | "next" }) {
  const label = direction === "previous" ? "Previous" : "Next";
  const Icon = direction === "previous" ? ArrowLeft : ArrowRight;
  const content =
    direction === "previous" ? (
      <>
        <Icon size={12} aria-hidden className="transition-transform group-hover:-translate-x-0.5" />
        <span className="underline decoration-ink/35 underline-offset-4 group-hover:decoration-transparent">
          {label}
        </span>
      </>
    ) : (
      <>
        <span className="underline decoration-ink/35 underline-offset-4 group-hover:decoration-transparent">
          {label}
        </span>
        <Icon size={12} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
      </>
    );
  if (!href) {
    return (
      <span className="inline-flex h-7 items-center gap-1.5 px-2 text-ink-faint [&_span]:no-underline">{content}</span>
    );
  }
  return (
    <Link
      href={href}
      rel={direction === "previous" ? "prev" : "next"}
      className="group inline-flex h-7 items-center gap-1.5 px-2 text-ink"
    >
      {content}
    </Link>
  );
}

/** Page numbers around the current one, with gaps: 1 … 4 5 6 … 20. */
function pageWindow(page: number, pages: number): (number | null)[] {
  const wanted = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...wanted].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((n, index) => {
    if (index > 0 && n - sorted[index - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}
