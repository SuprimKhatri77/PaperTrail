import type { ReactNode } from "react";

import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";
import { cn } from "@/lib/utils";

export { PageTitle, StatStrip } from "@/components/site/page";

/*
 * Every admin page has the same shape, so it reads the same everywhere:
 *
 *   <AdminPage crumbs={…}>          top bar: Admin / Universities / Pokhara
 *     <PageTitle … actions={…} />   framed title band with the main action
 *     <StatStrip … />               key numbers (detail pages)
 *     <AdminSection title=…>        a list: toolbar, table, pagination
 *     <FormSection title=…>         label and help on the left, form on the right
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
      <div className="flex flex-1 flex-col pb-16">{children}</div>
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

/** A form block: what it is and what it changes on the left, the fields on the right. */
export function FormSection({
  id,
  title,
  description,
  tone = "default",
  children,
}: {
  id?: string;
  title: string;
  description?: ReactNode;
  tone?: "default" | "danger";
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="grid gap-5 border-b border-line px-4 py-8 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-12"
    >
      <div>
        <h2 className={cn("text-sm font-medium", tone === "danger" ? "text-danger" : "text-ink")}>{title}</h2>
        {description ? <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{description}</p> : null}
      </div>
      <div className="min-w-0 max-w-2xl">{children}</div>
    </section>
  );
}

/** Deleting, always last on a detail page. */
export function DangerZone({ title, description, children }: { title: string; description: ReactNode; children: ReactNode }) {
  return (
    <FormSection title={title} description={description} tone="danger">
      {children}
    </FormSection>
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

/** A toolbar and table rows, for lists that are loading. */
export function ListSkeleton({ rows = 8, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div aria-hidden className="border-b border-line">
      <div className="flex h-[53px] items-center gap-3 border-b border-line px-4">
        <span className="skeleton block h-3 w-56" />
        <span className="skeleton block h-6 w-28" />
      </div>
      <div className="h-10 border-b border-line bg-surface" />
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex h-12 items-center gap-8 border-b border-line px-4 last:border-b-0">
          {Array.from({ length: columns }, (_, column) => (
            <span
              key={column}
              className={cn("skeleton block h-2.5", column === 0 ? "w-48" : column === columns - 1 ? "ml-auto w-8" : "w-20")}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Form fields that are loading, in the FormSection layout. */
export function FormSkeleton({ fields = 4 }: { fields?: number }) {
  return (
    <div aria-hidden className="grid gap-5 border-b border-line px-4 py-8 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-12">
      <div className="grid content-start gap-2">
        <span className="skeleton block h-3.5 w-24" />
        <span className="skeleton block h-3 w-48" />
      </div>
      <div className="grid max-w-2xl gap-7">
        {Array.from({ length: fields }, (_, field) => (
          <div key={field} className="grid gap-3">
            <span className="skeleton block h-2.5 w-20" />
            <span className="block h-px bg-line-strong" />
          </div>
        ))}
      </div>
    </div>
  );
}
