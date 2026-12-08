import { cn } from "@/lib/utils";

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

