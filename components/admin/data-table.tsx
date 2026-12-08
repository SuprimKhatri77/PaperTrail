import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

export function DataTable({ className, ...props }: ComponentProps<"table">) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface-raised shadow-sm">
      <table className={cn("w-full min-w-[560px] text-left text-sm", className)} {...props} />
    </div>
  );
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      className={cn("h-10 border-b border-line bg-paper px-4 text-[13px] font-medium text-ink-soft", className)}
      {...props}
    />
  );
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("h-12 border-b border-line px-4 text-ink last:border-b-0", className)} {...props} />;
}

/** A row whose first cell holds the link; the whole row is clickable via an overlay. */
export function Tr({ className, ...props }: ComponentProps<"tr">) {
  return (
    <tr
      className={cn("relative transition-colors hover:bg-paper [&:last-child>td]:border-b-0", className)}
      {...props}
    />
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
    <div className="hatch flex flex-col items-center rounded-lg border border-dashed border-line-strong px-6 py-14 text-center">
      <h2 className="text-[15px] font-medium">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm text-ink-soft">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function TableSkeleton({ rows = 4, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div className="rounded-lg border border-line bg-surface-raised" aria-hidden>
      <div className="h-10 border-b border-line bg-paper" />
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex h-12 items-center gap-6 border-b border-line px-4 last:border-b-0">
          {Array.from({ length: columns }, (_, column) => (
            <span key={column} className={cn("skeleton h-3.5", column === 0 ? "w-48" : "w-20")} />
          ))}
        </div>
      ))}
    </div>
  );
}
