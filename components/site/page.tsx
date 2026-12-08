import type { ReactNode } from "react";

import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";
import { cn } from "@/lib/utils";
import { breadcrumbJsonLd, JsonLd } from "./json-ld";

/** Content width and gutters shared by every public page. */
export function SitePage({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14", className)}>
      {children}
    </div>
  );
}

/**
 * Title block of a public page: breadcrumbs, an optional small label above
 * the title (e.g. "Bachelor's · Semester-wise"), the title, a description
 * and optional actions on the right.
 */
export function PageHeading({
  crumbs,
  eyebrow,
  title,
  description,
  actions,
}: {
  crumbs?: Crumb[];
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-10 animate-rise">
      {crumbs ? (
        <>
          <Breadcrumbs items={crumbs} className="mb-6" />
          <JsonLd data={breadcrumbJsonLd(crumbs)} />
        </>
      ) : null}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow ? <p className="mb-2 font-mono text-xs text-ink-muted">{eyebrow}</p> : null}
          <h1 className="text-[32px] leading-[1.1] font-medium tracking-[-0.025em] text-balance sm:text-[40px]">
            {title}
          </h1>
          {description ? (
            <p className="mt-3 max-w-[42rem] text-[15px] leading-[1.65] text-ink-soft sm:text-base">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

export function PageHeadingSkeleton({ crumbs = true }: { crumbs?: boolean }) {
  return (
    <div className="mb-10" aria-hidden>
      {crumbs ? <span className="skeleton mb-6 block h-3.5 w-48" /> : null}
      <span className="skeleton mb-3 block h-3 w-32" />
      <span className="skeleton block h-10 w-72 max-w-full" />
      <span className="skeleton mt-4 block h-4 w-96 max-w-full" />
    </div>
  );
}
