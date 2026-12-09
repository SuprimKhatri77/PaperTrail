import type { ReactNode } from "react";

import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";
import { ListSkeleton } from "@/components/ui/list-skeleton";
import { cn } from "@/lib/utils";

export { PageTitle, StatStrip } from "@/components/site/page";
export { ListSkeleton } from "@/components/ui/list-skeleton";

/*
 * Every admin page has the same shape, so it reads the same everywhere:
 *
 *   <AdminPage crumbs={…}>          top bar: Admin / Universities / Pokhara
 *     <PageTitle … actions={…} />   framed title band with the main action
 *     <StatStrip … />               key numbers (detail pages)
 *     <AdminSection title=…>        a list: toolbar, table, pagination
 *     <AdminSection title="Details"> an AdminForm (components/admin/form.tsx):
 *                                   fields on a grid, a live preview beside them
 *     <DangerZone …>                delete, last
 *   </AdminPage>
 */

export function AdminPage({
  crumbs = [],
  actions,
  children,
}: {
  /** After "Admin"; the last one is the current page. */
  crumbs?: Crumb[];
  /** Small controls on the right of the top bar. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="flex min-w-0 flex-1 flex-col bg-paper">
      <AdminTopBar crumbs={crumbs} actions={actions} />
      <div className="flex flex-1 flex-col">{children}</div>
    </main>
  );
}

const barClasses = "sticky top-0 z-30 flex h-12 shrink-0 items-center gap-2 border-b border-line bg-paper/90 px-3 backdrop-blur-md lg:px-4";

function AdminTopBar({ crumbs, actions }: { crumbs: Crumb[]; actions?: ReactNode }) {
  const items: Crumb[] = [{ label: "Admin", href: crumbs.length ? "/admin" : undefined }, ...crumbs];
  return (
    <header className={barClasses}>
      <SidebarToggle label="Open admin menu" />
      <span aria-hidden className="h-4 w-px shrink-0 bg-line lg:hidden" />
      <Breadcrumbs items={items} className="ml-1 min-w-0 flex-1 lg:ml-0" compact />
      {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
    </header>
  );
}

/**
 * A block of the page with a header row: a title, an optional count and
 * description, and actions on the right. Lists sit flush (toolbar and table
 * run edge to edge); pass `padded` for anything else.
 */
export function AdminSection({
  id,
  title,
  count,
  description,
  actions,
  padded = false,
  className,
  children,
}: {
  id?: string;
  title: string;
  count?: number;
  description?: ReactNode;
  actions?: ReactNode;
  padded?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const headingId = id ? `${id}-heading` : undefined;
  return (
    <section id={id} aria-labelledby={headingId} className={cn("border-b border-line", className)}>
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-2.5">
        <div className="min-w-0">
          <h2 id={headingId} className="flex items-baseline gap-2 text-sm font-medium text-ink">
            {title}
            {count !== undefined ? (
              <span className="tabular font-mono text-[11px] font-normal text-ink-muted">{count.toLocaleString("en")}</span>
            ) : null}
          </h2>
          {description ? <p className="mt-0.5 text-xs text-ink-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {padded ? <div className="px-4 py-5">{children}</div> : children}
    </section>
  );
}

/** Panels side by side (stacked on phones), e.g. Profile beside Password. */
export function PanelGrid({ children }: { children: ReactNode }) {
  return <div className="grid divide-line border-b border-line lg:grid-cols-2 lg:divide-x">{children}</div>;
}

/** A small self-contained form or block in a PanelGrid: a heading and a line of help above it. */
export function Panel({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 border-b border-line px-4 pt-5 pb-7 last:border-b-0 lg:border-b-0">
      <h2 className="text-sm font-medium text-ink">{title}</h2>
      {description ? <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{description}</p> : null}
      <div className="mt-6">{children}</div>
    </section>
  );
}

/** Deleting, always last on a detail page: one row, what it does on the left and the button on the right. */
export function DangerZone({ title, description, children }: { title: string; description: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-b border-line px-4 py-5">
      <div className="min-w-0 max-w-2xl">
        <h2 className="text-sm font-medium text-danger">{title}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{description}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </section>
  );
}

// ------------------------------------------------------------------ skeletons

/** Loading state of an admin page: the top bar, a title band, then `children` (or a list). */
export function AdminPageSkeleton({
  stats = false,
  children,
}: {
  stats?: boolean;
  children?: ReactNode;
}) {
  return (
    <main className="flex min-w-0 flex-1 flex-col bg-paper" aria-busy>
      <header className={barClasses}>
        <SidebarToggle label="Open admin menu" />
        <span className="skeleton ml-1 block h-3 w-44 lg:ml-0" aria-hidden />
      </header>
      <div aria-hidden>
        <div className="lp-hatch border-b border-line px-4 py-6">
          <div className="border border-line bg-surface px-5 py-5 sm:px-6">
            <span className="skeleton block h-3 w-24" />
            <span className="skeleton mt-4 block h-7 w-64 max-w-full" />
            <span className="skeleton mt-3 block h-3.5 w-96 max-w-full" />
          </div>
        </div>
        {stats ? (
          <div className="flex border-b border-line">
            {[0, 1, 2, 3].map((cell) => (
              <div key={cell} className="min-w-28 border-r border-line px-4 py-3 sm:min-w-36">
                <span className="skeleton block h-2.5 w-16" />
                <span className="skeleton mt-2 block h-4 w-10" />
              </div>
            ))}
          </div>
        ) : null}
        {children ?? <ListSkeleton />}
      </div>
    </main>
  );
}

/** A form that is loading, in the AdminForm layout: field groups on the left, the preview aside on the right. */
export function FormSkeleton({ fields = 4 }: { fields?: number }) {
  return (
    <div aria-hidden className="grid border-b border-line lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="px-4 pt-5 pb-7">
        <span className="skeleton block h-3.5 w-40" />
        <div className="mt-7 grid gap-x-8 gap-y-8 sm:grid-cols-6">
          {Array.from({ length: fields }, (_, field) => (
            <div key={field} className={cn("grid gap-3", field % 2 === 0 ? "sm:col-span-4" : "sm:col-span-2")}>
              <span className="skeleton block h-2.5 w-20" />
              <span className="block h-px bg-line-strong" />
            </div>
          ))}
        </div>
      </div>
      <div className="hidden border-l border-line bg-surface/50 px-5 py-5 lg:block">
        <span className="skeleton block h-2.5 w-16" />
        <span className="mt-4 block h-36 border border-line bg-paper" />
      </div>
    </div>
  );
}
