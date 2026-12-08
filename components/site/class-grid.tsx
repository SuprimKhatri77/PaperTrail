import Link from "next/link";

import { classHref } from "@/lib/catalog/paths";
import type { listSchoolClasses } from "@/lib/catalog/queries";

type SchoolClass = Awaited<ReturnType<typeof listSchoolClasses>>[number];

export function ClassGrid({ classes }: { classes: SchoolClass[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {classes.map((schoolClass) => (
        <li key={schoolClass.id}>
          <Link
            href={classHref(schoolClass.slug)}
            className="flex h-full flex-col rounded-xl border border-line bg-surface-raised px-4 py-4 shadow-sm transition-colors hover:bg-sunken"
          >
            <span className="font-medium tracking-[-0.01em]">
              {schoolClass.name}
            </span>
            <span className="mt-1 font-mono text-xs tabular text-ink-muted">
              {schoolClass.subjectCount}{" "}
              {schoolClass.subjectCount === 1 ? "subject" : "subjects"}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ClassGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <ul
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
      aria-hidden
    >
      {Array.from({ length: count }, (_, index) => (
        <li
          key={index}
          className="rounded-xl border border-line bg-surface-raised px-4 py-4 shadow-sm"
        >
          <span className="skeleton block h-5 w-20" />
          <span className="skeleton mt-2 block h-3.5 w-16" />
        </li>
      ))}
    </ul>
  );
}

export function ClassesEmpty() {
  return (
    <div className="hatch rounded-xl border border-dashed border-line-strong px-6 py-12 text-center">
      <p className="font-medium">No school classes yet</p>
      <p className="mt-1 text-sm text-ink-soft">
        Classes and their subjects will show up here once they are added.
      </p>
    </div>
  );
}
