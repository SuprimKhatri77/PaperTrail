import type { Route } from "next";
import { CaretRight } from "@phosphor-icons/react/ssr";
import Link from "next/link";

import { cn } from "@/lib/utils";

export type SubjectListItem = {
  id: string;
  slug: string;
  name: string;
  code: string | null;
  term: number | null;
  paperCount: number;
  noteCount: number;
};

function Count({ value, one, many }: { value: number; one: string; many: string }) {
  return (
    <span className={cn("tabular", value === 0 && "text-ink-muted/70")}>
      {value} {value === 1 ? one : many}
    </span>
  );
}

/** A list of subjects; each row links to the subject page given by `hrefFor`. */
export function SubjectList({
  subjects,
  hrefFor,
  className,
}: {
  subjects: SubjectListItem[];
  hrefFor: (subject: SubjectListItem) => Route;
  className?: string;
}) {
  return (
    <ul
      className={cn(
        "divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface-raised",
        className,
      )}
    >
      {subjects.map((subject) => (
        <li key={subject.id}>
          <Link
            href={hrefFor(subject)}
            className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-sunken"
          >
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <span className="text-[15px] font-medium text-ink">{subject.name}</span>
                {subject.code ? (
                  <span className="font-mono text-xs text-ink-muted">{subject.code}</span>
                ) : null}
              </span>
              <span className="mt-0.5 block font-mono text-xs text-ink-muted">
                <Count value={subject.paperCount} one="paper" many="papers" />
                {" · "}
                <Count value={subject.noteCount} one="note" many="notes" />
              </span>
            </span>
            <CaretRight
              size={14}
              className="shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function SubjectListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div
      className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface-raised"
      aria-hidden
    >
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="px-4 py-3.5">
          <span className="skeleton block h-4 w-48 max-w-full" />
          <span className="skeleton mt-2 block h-3 w-32" />
        </div>
      ))}
    </div>
  );
}

export function EmptyLine({ children }: { children: string }) {
  return (
    <p className="rounded-lg border border-dashed border-line-strong px-4 py-5 text-sm text-ink-muted">
      {children}
    </p>
  );
}
