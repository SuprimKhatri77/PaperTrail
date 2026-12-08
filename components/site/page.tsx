import type { ReactNode } from "react";

import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";
import { cn } from "@/lib/utils";
import { breadcrumbJsonLd, JsonLd } from "./json-ld";

/*
 * Page layout inside the app shell, after Langfuse's page header:
 *
 *   <SitePage crumbs={…} actions={…}>   44px top bar: sidebar toggle, breadcrumbs, actions
 *     <PageTitle title=… meta=… />      title band with a bottom border
 *     <FilterTable>…</FilterTable>      tables run edge to edge
 *     <PageBody>…panels…</PageBody>     or padded content (dashboards, viewers)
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
      <div className={cn("flex w-full flex-1 flex-col", className)}>{children}</div>
    </>
  );
}

const chromeRow = "flex h-11 shrink-0 items-center border-b border-line";

export function TopBar({ crumbs, actions }: { crumbs?: Crumb[]; actions?: ReactNode }) {
  return (
    <header className={cn(chromeRow, "sticky top-0 z-30 gap-2 bg-paper px-3")}>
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

/** Title band under the top bar: title and badges on the left, actions on the right. */
export function PageTitle({
  title,
  description,
  meta,
  actions,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** Badges or facts beside the title. */
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-2.5",
        className,
      )}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <h1 className="text-base font-semibold text-ink">{title}</h1>
          {meta ? <div className="flex flex-wrap items-center gap-1.5">{meta}</div> : null}
        </div>
        {description ? <p className="mt-0.5 max-w-3xl text-sm text-ink-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-1.5">{actions}</div> : null}
    </div>
  );
}

/**
 * Key numbers in a band under the title (Langfuse's detail-page summary):
 * cells split by hairlines. Scrolls sideways on narrow screens.
 */
export function StatStrip({ items }: { items: { label: string; value: ReactNode; hint?: ReactNode }[] }) {
  return (
    <dl className="flex overflow-x-auto border-b border-line">
      {items.map((item) => (
        <div key={item.label} className="min-w-28 shrink-0 border-r border-line px-4 py-2.5 last:border-r-0 sm:min-w-36">
          <dt className="text-xs text-ink-muted">{item.label}</dt>
          <dd className="tabular mt-0.5 flex items-baseline gap-1.5 text-base font-semibold text-ink">
            {item.value}
            {item.hint ? <span className="text-xs font-normal text-ink-muted">{item.hint}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Padded page content, for dashboards and viewers (tables go straight into the page). */
export function PageBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("flex flex-1 flex-col gap-4 p-4", className)}>{children}</div>;
}

/** A bordered box with a header bar, for tables and lists inside a padded page. */
export function Panel({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("min-w-0 overflow-hidden rounded-lg border border-line bg-surface-raised", className)}>
      <div className="flex min-h-10 items-center justify-between gap-4 border-b border-line px-4 py-2">
        <div className="min-w-0">
          <h2 className="text-sm font-medium text-ink">{title}</h2>
          {description ? <p className="text-xs text-ink-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** Loading state for a whole page: top bar and title band. Add table skeletons below. */
export function SitePageSkeleton({ children }: { children?: ReactNode }) {
  return (
    <>
      <header className={cn(chromeRow, "sticky top-0 z-30 gap-2 bg-paper px-3")}>
        <SidebarToggle />
        <span aria-hidden className="h-4 w-px bg-line" />
        <span className="skeleton ml-1 block h-3 w-48" aria-hidden />
      </header>
      <div className="flex w-full flex-1 flex-col" aria-hidden>
        <div className="flex h-11 items-center border-b border-line px-4">
          <span className="skeleton block h-4 w-48 max-w-full" />
        </div>
        {children}
      </div>
    </>
  );
}
