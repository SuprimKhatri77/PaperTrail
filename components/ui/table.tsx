import type { ComponentProps, ReactNode } from "react";

import { HoverGlide } from "@/components/ui/hover-glide";
import { cn } from "@/lib/utils";

/*
 * Dense data tables in the Langfuse style: they run edge to edge (no outer
 * box), a muted header row, 12px rows split by hairlines, and a footer bar
 * with the row count. Put them straight into a page, or inside a <Panel>.
 *
 * Make a whole row clickable by giving its main link `rowLinkClasses`, which
 * stretches the link over the row (the row is `relative`). Hovering glides
 * one highlight from row to row (HoverGlide), like the site's other lists. Search, filters
 * and pages come from the server (<ListToolbar>, <Pagination>).
 */

export function DataTable({
  className,
  minWidth = 560,
  footer,
  boxed = false,
  ...props
}: ComponentProps<"table"> & {
  minWidth?: number;
  /** In a padded page (admin): a rounded border around the table. */
  boxed?: boolean;
  /** A bar under the table, usually <RowCount>. */
  footer?: ReactNode;
}) {
  return (
    <div className={cn("w-full", boxed && "overflow-hidden rounded-lg border border-line bg-surface-raised")}>
      <div className="w-full overflow-x-auto">
        <HoverGlide items="tr[data-row]">
          <table
            className={cn("w-full border-separate border-spacing-0 text-left text-xs", className)}
            style={{ minWidth }}
            {...props}
          />
        </HoverGlide>
      </div>
      {footer ? (
        <div className="flex h-10 items-center justify-between gap-4 border-t border-line px-4 text-xs text-ink-muted">
          {footer}
        </div>
      ) : null}
    </div>
  );
}

const edge = "first:pl-4 last:pr-4";

export function Th({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      className={cn(
        "h-9 border-b border-line bg-surface px-2 text-sm font-medium whitespace-nowrap text-ink-muted",
        // Public pages: monospace column labels, as on the landing.
        "site:h-10 site:font-mono site:text-[11px] site:font-normal",
        edge,
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  // Public pages give rows more room (site:), admin keeps the dense 36px.
  return <td className={cn("h-9 border-b border-line px-2 text-ink site:h-12 site:py-2.5 site:text-[13px]", edge, className)} {...props} />;
}

/** A body row; the table's hover highlight glides between these. */
export function Tr({ className, ...props }: ComponentProps<"tr">) {
  return (
    <tr
      data-row
      className={cn("relative [tbody:last-child>&:last-child>td]:border-b-0", className)}
      {...props}
    />
  );
}

/** A full-width band between row groups (e.g. one per semester). */
export function GroupRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="h-8 border-b border-line bg-sunken/50 px-4 text-xs font-medium text-ink-muted site:h-10">
        {children}
      </td>
    </tr>
  );
}

/** Put on the row's main link: it covers the whole row so any cell is clickable. */
export const rowLinkClasses =
  "font-medium text-ink outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent";

/** Right-aligned header for number columns. */
export function NumTh({ className, ...props }: ComponentProps<"th">) {
  return <Th className={cn("text-right", className)} {...props} />;
}

/** Small grey number cell, right aligned. */
export function NumTd({ className, ...props }: ComponentProps<"td">) {
  return <Td className={cn("tabular text-right font-mono text-ink-soft", className)} {...props} />;
}

/** "3 programs" in a table footer. */
export function RowCount({ count, one, many }: { count: number; one: string; many: string }) {
  return (
    <span className="tabular">
      {count} {count === 1 ? one : many}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <h2 className="text-sm font-medium text-ink">{title}</h2>
      <p className="mt-1 max-w-sm text-sm text-ink-muted">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function TableSkeleton({ rows = 4, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div aria-hidden>
      <div className="h-9 border-b border-line bg-surface" />
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex h-9 items-center gap-6 border-b border-line px-4 last:border-b-0">
          {Array.from({ length: columns }, (_, column) => (
            <span key={column} className={cn("skeleton h-2.5", column === 0 ? "w-40" : "w-14")} />
          ))}
        </div>
      ))}
    </div>
  );
}
