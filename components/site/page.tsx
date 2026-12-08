import type { ReactNode } from "react";

import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";
import { cn } from "@/lib/utils";
import { breadcrumbJsonLd, JsonLd } from "./json-ld";

/*
 * Page layout inside the app shell:
 *
 *   <SitePage crumbs={…} actions={…}>     sticky top bar: sidebar toggle, breadcrumbs, actions
 *     <PageTitle title=… description=… />
 *     …tables, tabs, panels…
 *   </SitePage>
 */

export function SitePage({
  crumbs,
  actions,
  className,
  children,
}: {
  crumbs?: Crumb[];
  /** Small controls on the right of the top bar. */
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <>
      <TopBar crumbs={crumbs} actions={actions} />
      <div className={cn("w-full flex-1 px-4 py-6 sm:px-6", className)}>{children}</div>
    </>
  );
}

export function TopBar({ crumbs, actions }: { crumbs?: Crumb[]; actions?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center gap-2 border-b border-line bg-paper/90 px-3 backdrop-blur-md sm:px-4">
      <SidebarToggle />
      <span aria-hidden className="h-4 w-px shrink-0 bg-line" />
      {crumbs && crumbs.length > 0 ? (
        <>
          <Breadcrumbs items={crumbs} className="ml-1 flex-1" compact />
          <JsonLd data={breadcrumbJsonLd(crumbs)} />
        </>
      ) : (
        <span className="flex-1" />
      )}
      {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
    </header>
  );
}

/** Title block at the top of the page body. */
export function PageTitle({
  title,
  description,
  meta,
  actions,
  className = "mb-6",
}: {
  title: ReactNode;
  description?: ReactNode;
  /** A row of badges or facts under the title. */
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between", className)}>
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-[-0.015em] text-balance">{title}</h1>
        {description ? <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-ink-muted">{description}</p> : null}
        {meta ? <div className="mt-2.5 flex flex-wrap items-center gap-1.5">{meta}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

/** A titled block within a page (e.g. "Recently added"). */
export function Section({
  title,
  description,
  actions,
  children,
  className = "mt-8 first:mt-0",
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          {description ? <p className="mt-0.5 text-[13px] text-ink-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** Loading state for a whole page: top bar plus title lines. Add table skeletons below. */
export function SitePageSkeleton({ children }: { children?: ReactNode }) {
  return (
    <>
      <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center gap-3 border-b border-line bg-paper px-3 sm:px-4">
        <SidebarToggle />
        <span aria-hidden className="h-4 w-px bg-line" />
        <span className="skeleton block h-3 w-48" aria-hidden />
      </header>
      <div className="w-full flex-1 px-4 py-6 sm:px-6" aria-hidden>
        <span className="skeleton block h-6 w-56 max-w-full" />
        <span className="skeleton mt-2 mb-6 block h-3.5 w-80 max-w-full" />
        {children}
      </div>
    </>
  );
}
