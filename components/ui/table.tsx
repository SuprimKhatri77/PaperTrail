import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

/*
 * Dense data tables: hairline borders, a muted header row, 40px rows.
 * Make a whole row clickable by giving its main link `rowLinkClasses`, which
 * stretches the link over the row (the row is `relative`).
 */

export function DataTable({
  className,
  minWidth = 560,
  ...props
}: ComponentProps<"table"> & { minWidth?: number }) {
  return (
    <div className="overflow-x-auto rounded-md border border-line bg-surface-raised">
      <table
        className={cn("w-full text-left text-[13px]", className)}
        style={{ minWidth }}
        {...props}
      />
    </div>
  );
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      className={cn(
        "h-9 border-b border-line bg-sunken/60 px-3 text-xs font-medium whitespace-nowrap text-ink-muted",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("h-10 border-b border-line px-3 text-ink", className)} {...props} />;
}

export function Tr({ className, ...props }: ComponentProps<"tr">) {
  return (
    <tr
      className={cn(
        "relative transition-colors duration-100 hover:bg-sunken/70 [&:last-child>td]:border-b-0",
        className,
      )}
      {...props}
    />
  );
}

/** Put on the row's main link: it covers the whole row so any cell is clickable. */
export const rowLinkClasses =
  "font-medium text-ink outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent";

/** Small grey number cell, right aligned. */
export function NumTd({ className, ...props }: ComponentProps<"td">) {
  return <Td className={cn("tabular text-right font-mono text-xs text-ink-soft", className)} {...props} />;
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
    <div className="flex flex-col items-center rounded-md border border-dashed border-line-strong px-6 py-12 text-center">
      <h2 className="text-sm font-medium">{title}</h2>
      <p className="mt-1 max-w-sm text-[13px] text-ink-muted">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function TableSkeleton({ rows = 4, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div className="overflow-hidden rounded-md border border-line bg-surface-raised" aria-hidden>
      <div className="h-9 border-b border-line bg-sunken/60" />
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex h-10 items-center gap-6 border-b border-line px-3 last:border-b-0">
          {Array.from({ length: columns }, (_, column) => (
            <span key={column} className={cn("skeleton h-3", column === 0 ? "w-48" : "w-16")} />
          ))}
        </div>
      ))}
    </div>
  );
}
