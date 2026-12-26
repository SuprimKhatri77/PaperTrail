import type { ReactNode } from "react";

import { Corners } from "@/components/landing/frame";
import { NavSwitch } from "@/components/shell/nav-switch";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";
import { cn } from "@/lib/utils";
import { breadcrumbJsonLd, JsonLd } from "./json-ld";

/*
 * A public page inside the site shell (components/shell/app-shell.tsx), after
 * langfuse.com's docs pages:
 *
 *   <SitePage crumbs={…} bar={…} actions={…} rail={…}>   <main> in the middle column; the rail fills the right one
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
  bar,
  actions,
  topBar,
  rail,
  className,
  children,
}: {
  crumbs?: Crumb[];
  /**
   * A catalog page's <CatalogBar> (components/shell/catalog-bar.tsx), shown in the top bar in place of the
   * breadcrumbs unless the visitor picked the sidebar tree.
   */
  bar?: ReactNode;
  /** Small controls on the right of the top bar. */
  actions?: ReactNode;
  /** A top bar of the page's own instead (one in a Suspense boundary, around <TopBar>); crumbs, bar and actions are then unused. */
  topBar?: ReactNode;
  /** The right rail: on this page, related links, most viewed (see components/site/rail.tsx). */
  rail?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <>
      <main className={mainCell}>
        {topBar ?? <TopBar crumbs={crumbs} bar={bar} actions={actions} />}
        <div className={cn("flex w-full flex-1 flex-col", className)}>{children}</div>
      </main>
      {rail ? <PageRail>{rail}</PageRail> : null}
    </>
  );
}

export function PageRail({ children }: { children: ReactNode }) {
  return (
    <aside aria-label="Related" className={railCell}>
      <div className="sticky top-14 max-h-[calc(100dvh-3.5rem)] overflow-y-auto">{children}</div>
    </aside>
  );
}

/** The top bar's row: breadcrumbs on the left, small controls on the right. */
export const topBarClasses =
  "sticky top-14 z-30 flex h-11 shrink-0 items-center gap-2 border-b border-line bg-paper/90 px-3 backdrop-blur-md lg:px-4";

/**
 * Breadcrumbs under the site navigation, sticking below it while the page
 * scrolls. On a catalog page (`bar`) they give way to the catalog bar,
 * unless the visitor picked the sidebar tree: both are rendered, and
 * <html>'s data-nav shows one (globals.css), so the first paint is right
 * and the page stays static. The bar/tree switch shows on every
 * page while the bar is picked. The phone drawer's toggle is the tree's.
 */
export function TopBar({ crumbs, bar, actions }: { crumbs?: Crumb[]; bar?: ReactNode; actions?: ReactNode }) {
  return (
    <header className={topBarClasses}>
      <SidebarToggle className="nav-bar:hidden" />
      <span aria-hidden className="h-4 w-px shrink-0 bg-line nav-bar:hidden lg:hidden" />
      {crumbs && crumbs.length > 0 ? (
        <>
          <Breadcrumbs
            items={crumbs}
            className={cn("ml-1 flex-1 lg:ml-0 nav-bar:ml-0", bar ? "nav-bar:hidden" : undefined)}
            compact
          />
          <JsonLd data={breadcrumbJsonLd(crumbs)} />
        </>
      ) : (
        <span className={cn("flex-1", bar ? "nav-bar:hidden" : undefined)} />
      )}
      {bar ? <div className="-ml-1.5 flex min-w-0 flex-1 nav-tree:hidden">{bar}</div> : null}
      {/* On every page, not only catalog ones: with the bar picked the sidebar (and its switch) is gone, so this is
          the only way back to the tree. */}
      <NavSwitch className="nav-tree:hidden" />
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
  titleAs: Title = "h1",
}: {
  title: ReactNode;
  description?: ReactNode;
  /** Badges or facts above the title. */
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
  /** "div" in a skeleton: the page's real h1 streams in after it, and a page should have one. */
  titleAs?: "h1" | "div";
}) {
  return (
    <div className={cn("lp-hatch border-b border-line px-4 py-6 sm:px-6", className)}>
      <div className="relative border border-line bg-surface">
        <Corners />
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-5 py-5 sm:px-6">
          <div className="min-w-0 motion-safe:animate-[lift_380ms_var(--ease-out)]">
            {meta ? <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">{meta}</div> : null}
            {/* Pretty, not the headings' balance: a long title fills its first line instead of stopping halfway. */}
            <Title className="text-[1.625rem] leading-[1.15] font-medium tracking-[-0.025em] text-pretty text-ink sm:text-[2rem]">
              {title}
            </Title>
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
    // On a phone, two a row (an odd last one takes the row), so none is cut
    // off at the edge. From sm, one row that scrolls sideways when it
    // overflows: focusable so keyboard users can scroll it.
    <dl
      tabIndex={0}
      className="flex flex-wrap outline-none focus-visible:ring-3 focus-visible:ring-ink/10 focus-visible:ring-inset sm:flex-nowrap sm:overflow-x-auto sm:border-b sm:border-line"
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="grow basis-1/2 border-r border-b border-line px-4 py-2.5 last:border-r-0 max-sm:even:border-r-0 sm:min-w-36 sm:shrink-0 sm:grow-0 sm:basis-auto sm:border-b-0"
        >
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
