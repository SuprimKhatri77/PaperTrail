import type { ReactNode } from "react";

import { AdminSection, barClasses, PageTitle, StatStrip } from "@/components/admin/page";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { Bone } from "@/components/ui/skeletons";
import { cn } from "@/lib/utils";

/*
 * Loading states for admin pages, built from the same parts as the pages
 * (top bar, title band, stat strip, sections, tables, form groups) so the
 * layout doesn't move when the data arrives. What's known before loading
 * (titles, descriptions, column names, field labels, buttons) shows as is;
 * only the data is drawn as grey bars.
 *
 *   <PageSkeleton crumbs={[{ label: "Universities" }]} title="Universities" …>
 *     <ToolbarSkeleton placeholder="Search by name" />
 *     <TableSkeleton columns={[{ label: "University" }, …]} />
 *   </PageSkeleton>
 */

// Shared with the public site; re-exported so admin pages import from one place.
export { Bone, ButtonSkeleton, type ColumnSkeleton, TableSkeleton, ToolbarSkeleton } from "@/components/ui/skeletons";

type CrumbSkeleton = { label: string; href?: string } | null;

/**
 * A whole page: the top bar (null crumbs are still loading), the title band
 * (no `title` means it's loading too), optional stats, then the sections.
 */
export function PageSkeleton({
  crumbs = [],
  title,
  description,
  meta = 0,
  actions,
  stats,
  children,
}: {
  crumbs?: CrumbSkeleton[];
  title?: string;
  /** Text, or `true` for a description that's still loading. */
  description?: ReactNode;
  /** How many facts or badges sit above the title. */
  meta?: number;
  actions?: ReactNode;
  /** Stat labels; their values load. */
  stats?: string[];
  children?: ReactNode;
}) {
  return (
    <main className="flex min-w-0 flex-1 flex-col bg-paper" aria-busy>
      <TopBarSkeleton crumbs={crumbs} />
      <div className="flex flex-1 flex-col">
        <PageTitle
          title={title ?? <Bone className="h-[0.8em] w-72" />}
          meta={
            meta
              ? Array.from({ length: meta }, (_, index) => (
                  // A badge's height (h-5), so the band is as tall as the loaded one.
                  <span key={index} className="inline-flex h-5 items-center">
                    <Bone className={index === 0 ? "w-20" : "w-16"} />
                  </span>
                ))
              : undefined
          }
          description={description === true ? <Bone className="h-3.5 w-96" /> : description}
          actions={actions}
        />
        {stats ? (
          <StatStrip items={stats.map((label) => ({ label, value: <Bone className="my-[3px] h-4 w-10" /> }))} />
        ) : null}
        {children}
      </div>
    </main>
  );
}

function TopBarSkeleton({ crumbs }: { crumbs: CrumbSkeleton[] }) {
  const items: CrumbSkeleton[] = [{ label: "Admin", href: crumbs.length ? "/admin" : undefined }, ...crumbs];
  return (
    <header className={barClasses}>
      <SidebarToggle label="Open admin menu" />
      <span aria-hidden className="h-4 w-px shrink-0 bg-line lg:hidden" />
      <ol
        aria-hidden
        className="ml-1 flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 text-[13px] text-ink-muted lg:ml-0 max-sm:[&>li:not(:nth-last-child(-n+2))]:hidden max-sm:[&>li:nth-last-child(2)>span:first-child]:hidden"
      >
        {items.map((item, index) => (
          <li key={index} className="inline-flex min-w-0 items-center gap-1.5">
            {index > 0 ? <span className="text-line-strong">/</span> : null}
            {item ? (
              <span className={cn("truncate", !item.href && "font-medium text-ink")}>{item.label}</span>
            ) : (
              <Bone className="w-24" />
            )}
          </li>
        ))}
      </ol>
    </header>
  );
}

/** A section whose title and description are known, with its content loading. */
export function SectionSkeleton({
  title,
  description,
  actions,
  className,
  children,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <AdminSection title={title} description={description} actions={actions} className={className}>
      {children}
    </AdminSection>
  );
}

export type FieldSkeleton = {
  label: string;
  /** The line of help under the field, as the form shows it. */
  hint?: string;
  /** Columns of six it spans (as in the form's grid). */
  span?: 2 | 3 | 4 | 6;
  /** A multi-line box, a choice of options, a file drop area, or a list (its caption is the label). */
  kind?: "input" | "textarea" | "choice" | "drop" | "list";
  /** A choice's options. */
  options?: { label: string; hint?: string }[];
};

export type GroupSkeleton = { title: string; description?: string; step?: number; fields: FieldSkeleton[] };

const spans = { 2: "sm:col-span-2", 3: "sm:col-span-3", 4: "sm:col-span-4", 6: "sm:col-span-6" };

/**
 * An AdminForm that is loading: its groups and field labels, the save bar,
 * and the aside (a preview card and notes) when the form has one.
 */
export function FormSkeleton({
  groups,
  aside = ["Preview"],
  submit = "Save changes",
  filled = true,
  saveBar = true,
}: {
  /** False when the submit button sits in the aside instead (the upload form). */
  saveBar?: boolean;
  groups: GroupSkeleton[];
  /** An edit form shows values loading; a new one shows empty fields. */
  filled?: boolean;
  /** Aside section labels; the first, "Preview", holds a card. Empty for none. */
  aside?: string[];
  submit?: string;
}) {
  const main = (
    <div className="flex min-w-0 flex-col">
      {groups.map((group) => (
        <div key={group.title} className="min-w-0 border-b border-line px-4 pt-5 pb-7">
          <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            {group.step ? (
              <span className="tabular font-mono text-[11px] text-ink-muted">
                {String(group.step).padStart(2, "0")}
              </span>
            ) : null}
            <span className="text-sm font-medium text-ink">{group.title}</span>
            {group.description ? <span className="text-[13px] text-ink-muted">{group.description}</span> : null}
          </span>
          <div className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-6">
            {group.fields.map((field) => (
              <Field key={field.label} field={field} filled={filled} />
            ))}
          </div>
        </div>
      ))}
      {saveBar ? (
        <div className="mt-auto flex items-center gap-3 border-b border-line px-4 py-3">
          <Bone className="h-2.5 w-28" />
          {filled ? null : <span className="ml-auto px-3 text-sm font-medium text-ink-soft">Cancel</span>}
          <span
            className={cn(
              "inline-flex h-8 items-center rounded-md bg-primary/40 px-3 text-sm font-medium text-primary-ink site:rounded-none",
              filled && "ml-auto",
            )}
          >
            {submit}
          </span>
        </div>
      ) : null}
    </div>
  );
  return (
    <div
      aria-hidden
      className={cn(
        aside.length > 0 && "grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_22rem]",
      )}
    >
      {main}
      {aside.length ? (
        <div className="border-t border-line bg-surface/50 lg:border-t-0 lg:border-l">
          {aside.map((label, index) => (
            <div key={label} className="border-b border-line px-5 py-5 last:border-b-0">
              <span className="font-mono text-[11px] text-ink-muted">{label}</span>
              {index === 0 && label === "Preview" ? (
                <div className="mt-3 grid gap-2.5 border border-line bg-paper px-4 py-4">
                  <Bone className="h-2.5 w-40" />
                  <Bone className="h-4 w-32" />
                  <Bone className="h-2.5 w-24" />
                </div>
              ) : (
                <div className="mt-3 grid gap-2">
                  <Bone className="h-2.5 w-full" />
                  <Bone className="h-2.5 w-2/3" />
                </div>
              )}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** One field that's loading, on its own (e.g. in a small form in a Panel). `className` sets its grid span. */
export function Field({ field, filled, className }: { field: FieldSkeleton; filled: boolean; className?: string }) {
  const span = className ?? spans[field.span ?? 6];
  const hint = field.hint ? <span className="text-xs text-ink-muted">{field.hint}</span> : null;
  if (field.kind === "choice") {
    // As ChoiceGroup draws it: a legend, then radios with a label and a hint.
    return (
      <div className={cn("min-w-0", span)}>
        <span className="mb-3 block text-xs text-ink-muted">{field.label}</span>
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          {(field.options ?? []).map((option) => (
            <span key={option.label} className="flex min-w-0 items-start gap-2.5">
              <span className="mt-0.5 size-4 shrink-0 rounded-full border border-line-strong bg-paper" />
              <span className="min-w-0">
                <span className="block text-sm text-ink-soft">{option.label}</span>
                {option.hint ? (
                  <span className="mt-0.5 block text-[12.5px] leading-snug text-ink-muted">{option.hint}</span>
                ) : null}
              </span>
            </span>
          ))}
        </div>
        {hint}
      </div>
    );
  }
  if (field.kind === "list") {
    return (
      <div className={span}>
        <span className="mt-2 block font-mono text-[11px] text-ink-muted">{field.label}</span>
        <div className="grid">
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <span key={row} className="flex items-center justify-between gap-4 px-2 py-2 text-[13px]">
              <Bone className={row % 2 ? "w-28" : "w-36"} />
              <Bone className="h-2.5 w-16" />
            </span>
          ))}
        </div>
      </div>
    );
  }
  if (field.kind === "drop") {
    return (
      <div className={cn("grid content-start gap-2", span)}>
        <div className="grid h-32 place-items-center border border-dashed border-line-strong bg-surface/50 px-4 text-center text-[13px] text-ink-soft">
          {field.label}
        </div>
        {hint}
      </div>
    );
  }
  const textarea = field.kind === "textarea";
  return (
    <div className={cn("grid content-start gap-1.5", span)}>
      <div className="relative pt-[18px]">
        {/* Filled: the label sits above the value. Empty: it rests in the box, as a placeholder. */}
        <span
          className={cn(
            "absolute left-0 text-xs text-ink-muted",
            filled ? "top-0" : "top-[27px] origin-left scale-[1.1667]",
          )}
        >
          {field.label}
        </span>
        <div
          className={cn("flex border-b border-line-strong", textarea ? "h-24 items-start pt-2.5" : "h-9 items-center")}
        >
          {filled ? <Bone className={textarea ? "w-2/3" : "w-32"} /> : null}
        </div>
      </div>
      {hint}
    </div>
  );
}

/** "View on the site ↗" while the page's link loads: same size and look, not a link yet. */
export function LinkSkeleton({ children = "View on the site" }: { children?: ReactNode }) {
  return (
    <span
      aria-hidden
      className="inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap text-ink-muted"
    >
      <span className="underline decoration-ink/20 underline-offset-4">{children}</span>
      <span className="size-[13px]" />
    </span>
  );
}

/** Plain rows in a section (a file list, a short list): an icon-sized dot, a name and a detail. */
export function RowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-hidden>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex h-[45px] items-center gap-3 border-b border-line px-4 last:border-b-0">
          <span className="skeleton size-[18px] shrink-0" />
          <Bone className={row % 2 ? "w-36" : "w-48"} />
          <Bone className="ml-auto h-2.5 w-16" />
        </div>
      ))}
    </div>
  );
}
