import type { ReactNode } from "react";

import { Corners } from "@/components/landing/frame";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";
import { cn } from "@/lib/utils";
import { breadcrumbJsonLd, JsonLd } from "./json-ld";

/*
 * A public page inside the site shell (components/shell/app-shell.tsx), after
 * langfuse.com's docs pages:
 *
 *   <SitePage crumbs={…} actions={…} rail={…}>   <main> in the middle column; the rail fills the right one
 *     <PageTitle title=… meta=… />                 title band with a bottom border
 *     <ListToolbar … /> <DataTable …/>            lists run edge to edge (server-paginated)
 *     <PageBody>…panels…</PageBody>                or padded content (dashboards, viewers)
 *   </SitePage>
 */

/** Grid cells in the shell: the page's main column and its right rail (wide screens only). */
export const mainCell = "flex min-w-0 flex-col bg-paper lg:col-start-2 lg:row-start-1";
const railCell = "hidden w-60 border-l border-lp-line xl:col-start-3 xl:row-span-2 xl:row-start-1 xl:block";

export function SitePage({
  crumbs,
  actions,
  rail,
  className,
  children,
}: {
  crumbs?: Crumb[];
  /** Small controls on the right of the top bar. */
  actions?: ReactNode;
  /** The right rail: on this page, related links, most viewed (see components/site/rail.tsx). */
  rail?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <>
      <main className={mainCell}>
        <TopBar crumbs={crumbs} actions={actions} />
        <div className={cn("flex w-full flex-1 flex-col", className)}>{children}</div>
      </main>
      {rail ? <PageRail>{rail}</PageRail> : null}
    </>
  );
}

function PageRail({ children }: { children: ReactNode }) {
  return (
    <aside aria-label="Related" className={railCell}>
      <div className="sticky top-14 max-h-[calc(100dvh-3.5rem)] overflow-y-auto">{children}</div>
    </aside>
  );
}

const chromeRow = "flex h-11 shrink-0 items-center border-b border-line";

/** Breadcrumbs under the site navigation, sticking below it while the page scrolls. */
export function TopBar({ crumbs, actions }: { crumbs?: Crumb[]; actions?: ReactNode }) {
  return (
    <header className={cn(chromeRow, "sticky top-14 z-30 gap-2 bg-paper/90 px-3 backdrop-blur-md lg:px-4")}>
      <SidebarToggle />
      <span aria-hidden className="h-4 w-px shrink-0 bg-line lg:hidden" />
      {crumbs && crumbs.length > 0 ? (
        <>
          <Breadcrumbs items={crumbs} className="ml-1 flex-1 lg:ml-0" compact />
          <JsonLd data={breadcrumbJsonLd(crumbs)} />
        </>
      ) : (
        <span className="flex-1" />
      )}
      {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
    </header>
  );
}

/**
 * Title band under the top bar, after the landing's hero: a framed panel with
 * crop marks on the diagonal hatch. Facts go above the title as dotted text.
 */
export function PageTitle({
  title,
  description,
  meta,
  actions,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** Badges or facts above the title. */
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("lp-hatch border-b border-line px-4 py-6 sm:px-6", className)}>
      <div className="relative border border-line bg-surface">
        <Corners />
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-5 py-5 sm:px-6">
          <div className="min-w-0 animate-[rise_380ms_var(--ease-out)]">
            {meta ? <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">{meta}</div> : null}
            <h1 className="text-[1.625rem] leading-[1.15] font-medium tracking-[-0.025em] text-ink sm:text-[2rem]">
              {title}
            </h1>
            {description ? (
              <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-soft">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap items-center gap-1.5">{actions}</div> : null}
        </div>
      </div>
    </div>
  );
}

/**
 * Key numbers in a band under the title (Langfuse's detail-page summary):
 * cells split by hairlines. Scrolls sideways on narrow screens.
 */
export function StatStrip({ items }: { items: { label: string; value: ReactNode; hint?: ReactNode }[] }) {
  return (
    // Focusable so keyboard users can scroll it sideways when it overflows.
    <dl
      tabIndex={0}
      className="flex overflow-x-auto border-b border-line outline-none focus-visible:ring-3 focus-visible:ring-ink/10 focus-visible:ring-inset"
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-28 shrink-0 border-r border-line px-4 py-2.5 last:border-r-0 sm:min-w-36">
          <dt className="font-mono text-[11px] text-ink-muted">{item.label}</dt>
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
    <section className={cn("min-w-0 overflow-hidden border border-line bg-surface", className)}>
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
export function SitePageSkeleton({ rail = false, children }: { rail?: boolean; children?: ReactNode }) {
  return (
    <>
      <main className={mainCell} aria-busy>
        <header className={cn(chromeRow, "sticky top-14 z-30 gap-2 bg-paper/90 px-3 backdrop-blur-md")}>
          <SidebarToggle />
          <span aria-hidden className="h-4 w-px bg-line lg:hidden" />
          <span className="skeleton ml-1 block h-3 w-48 lg:ml-0" aria-hidden />
        </header>
        <div className="flex w-full flex-1 flex-col" aria-hidden>
          <div className="lp-hatch border-b border-line px-4 py-6 sm:px-6">
            <div className="border border-line bg-surface px-5 py-5 sm:px-6">
              <span className="skeleton block h-4 w-24" />
              <span className="skeleton mt-4 block h-7 w-72 max-w-full" />
            </div>
          </div>
          {children}
        </div>
      </main>
      {rail ? (
        <PageRail>
          <div className="grid gap-3 p-5" aria-hidden>
            <span className="skeleton block h-3 w-24" />
            {[0, 1, 2, 3, 4].map((row) => (
              <span key={row} className="skeleton block h-3" style={{ width: `${90 - row * 10}%` }} />
            ))}
          </div>
        </PageRail>
      ) : null}
    </>
  );
}
