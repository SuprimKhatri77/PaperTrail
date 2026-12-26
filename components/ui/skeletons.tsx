import type { ReactNode } from "react";

import { DataTable, NumTd, NumTh, Td, Th } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/*
 * Loading pieces shared by the admin and the public site: grey bars for text
 * that's loading, a list toolbar, table rows under their real headings and a
 * button that isn't clickable yet. Pages build their loading states from
 * these plus their own title bands (components/admin/skeletons.tsx,
 * components/site/skeletons.tsx).
 */

/** A grey bar for one piece of text that's loading. */
export function Bone({ className }: { className?: string }) {
  return <span aria-hidden className={cn("skeleton inline-block h-3 w-24 max-w-full align-middle", className)} />;
}

/** A list's toolbar: the search box, its filters (by label) and the count. */
export function ToolbarSkeleton({
  placeholder,
  filters = [],
  count = true,
  filtersOneRow = false,
  className,
}: {
  placeholder: string;
  filters?: string[];
  /** Keep the filters on one row of their own on phones, as the papers explorer does (from sm up they flow inline). */
  filtersOneRow?: boolean;
  /** The "12 subjects" count on the right. */
  count?: boolean;
  /** Spacing overrides, for toolbars that aren't a ListToolbar (the papers explorer's). */
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-2.5", className)}
    >
      <span className="flex h-8 w-full max-w-sm min-w-0 items-center gap-2 border-b border-line-strong font-mono text-xs text-ink-faint sm:w-72 sm:flex-none">
        <span className="size-3.5 shrink-0" />
        {/* One line, cut off like the input's placeholder: a long one mustn't wrap while the page loads. */}
        <span className="min-w-0 truncate">{placeholder}</span>
      </span>
      {filtersOneRow ? (
        <span className="flex w-full min-w-0 gap-2 sm:contents">{chips(filters, true)}</span>
      ) : (
        chips(filters, false)
      )}
      {count ? (
        // A line of the count's 11px text, so the bar is as tall when it wraps on phones.
        <span className="ml-auto flex h-[1lh] items-center font-mono text-[11px]">
          <Bone className="h-2.5 w-20" />
        </span>
      ) : null}
    </div>
  );
}

/** The filter dropdowns' outlines; `tight` matches their narrower phone padding when they share a row. */
function chips(filters: string[], tight: boolean) {
  return filters.map((label) => (
    <span
      key={label}
      className={cn(
        "inline-flex h-8 min-w-0 items-center gap-1.5 border border-line-strong bg-paper pr-2 pl-2.5 text-xs",
        tight && "max-sm:gap-1 max-sm:pl-2",
      )}
    >
      <span className="shrink-0 font-mono text-[11px] text-ink-muted">{label}</span>
      <Bone className="w-16 min-w-0 shrink" />
      {/* The caret. */}
      <span className="size-[11px] shrink-0" />
    </span>
  ));
}

export type ColumnSkeleton = {
  label: string;
  /** Right-aligned (numbers, dates). */
  num?: boolean;
  /** Width class of the bar in each row. */
  bar?: string;
  /** Extra classes on the header cell (e.g. a fixed width). */
  className?: string;
  /** Extra classes on each row's cell, e.g. the same `hidden md:table-cell` as the heading. */
  cellClassName?: string;
};

/** Table rows that are loading, under the real column headings. */
export function TableSkeleton({
  columns,
  rows = 8,
  minWidth,
  groupEvery,
  footer,
}: {
  columns: ColumnSkeleton[];
  rows?: number;
  minWidth?: number;
  /** A group heading row (e.g. "Semester 1") before every this many rows. */
  groupEvery?: number;
  /** The bar under the table (a row count, pages), as the loaded table has. */
  footer?: ReactNode;
}) {
  return (
    <div aria-hidden>
      <DataTable minWidth={minWidth} footer={footer}>
        <thead>
          <tr>
            {columns.map((column) =>
              column.num ? (
                <NumTh key={column.label} className={column.className}>
                  {column.label}
                </NumTh>
              ) : (
                <Th key={column.label} className={column.className}>
                  {column.label}
                </Th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, row) => [
            groupEvery && row % groupEvery === 0 ? (
              <tr key={`group-${row}`}>
                <td colSpan={columns.length} className="h-10 border-b border-line bg-sunken/50 px-4">
                  <Bone className="h-2.5 w-20" />
                </td>
              </tr>
            ) : null,
            <tr key={row}>
              {columns.map((column, index) =>
                column.num ? (
                  <NumTd key={column.label} className={column.cellClassName}>
                    <Bone className={cn("h-2.5", column.bar ?? "w-8")} />
                  </NumTd>
                ) : (
                  <Td key={column.label} className={column.cellClassName}>
                    <Bone
                      className={cn("h-2.5", column.bar ?? (index === 0 ? (row % 3 === 1 ? "w-28" : "w-40") : "w-24"))}
                    />
                  </Td>
                ),
              )}
            </tr>,
          ])}
        </tbody>
      </DataTable>
    </div>
  );
}

/** A button whose target loads with the page (e.g. "Add program"): same size, not clickable yet. */
export function ButtonSkeleton({
  children,
  variant = "primary",
}: {
  children: ReactNode;
  variant?: "primary" | "secondary";
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium site:rounded-none",
        variant === "primary" ? "bg-primary/50 text-primary-ink" : "border border-line-strong text-ink-muted",
      )}
    >
      {children}
    </span>
  );
}
