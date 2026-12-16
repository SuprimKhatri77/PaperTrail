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

/** The top bar's classes (shared with its loading state in skeletons.tsx). */
export const barClasses =
  "sticky top-0 z-30 flex h-12 shrink-0 items-center gap-2 border-b border-line bg-paper/90 px-3 backdrop-blur-md lg:px-4";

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
              <span className="tabular font-mono text-[11px] font-normal text-ink-muted">
                {count.toLocaleString("en")}
              </span>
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

/** The edit form's section on a detail page (its props, shared with the loading state). */
export const detailsSection = {
  id: "details",
  title: "Details",
  description: "Edit and save. The preview beside the fields updates as you type.",
} as const;

/** Panels side by side (stacked on phones), e.g. Profile beside Password. */
export function PanelGrid({ children }: { children: ReactNode }) {
  return <div className="grid divide-line border-b border-line lg:grid-cols-2 lg:divide-x">{children}</div>;
}

/** A small self-contained form or block in a PanelGrid: a heading and a line of help above it. */
export function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 border-b border-line px-4 pt-5 pb-7 last:border-b-0 lg:border-b-0">
      <h2 className="text-sm font-medium text-ink">{title}</h2>
      {description ? <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{description}</p> : null}
      <div className="mt-6">{children}</div>
    </section>
  );
}

/** Deleting, always last on a detail page: one row, what it does on the left and the button on the right. */
export function DangerZone({
  title,
  description,
  children,
}: {
  title: string;
  description: ReactNode;
  children: ReactNode;
}) {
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
