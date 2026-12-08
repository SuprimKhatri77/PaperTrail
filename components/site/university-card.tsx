import { CaretRight } from "@phosphor-icons/react/ssr";
import Link from "next/link";

import { programHref } from "@/lib/catalog/paths";
import type { listUniversities } from "@/lib/catalog/queries";
import { termSystemLabel } from "@/lib/catalog/terms";
import type { TermSystem } from "@/lib/db/schema";

type University = Awaited<ReturnType<typeof listUniversities>>[number];

function termCountLabel(system: TermSystem, count: number) {
  const noun = system === "semester" ? "semester" : "year";
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export function UniversityCard({ university }: { university: University }) {
  return (
    <article className="flex flex-col rounded-xl border border-line bg-surface-raised shadow-sm">
      <header className="px-5 pt-5 pb-4">
        <h3 className="text-lg font-medium tracking-[-0.01em]">
          {university.name}
        </h3>
        {university.location ? (
          <p className="mt-0.5 text-sm text-ink-muted">{university.location}</p>
        ) : null}
      </header>
      {university.programs.length === 0 ? (
        <p className="border-t border-line px-5 py-4 text-sm text-ink-muted">
          No programs added yet.
        </p>
      ) : (
        <ul className="border-t border-line p-2">
          {university.programs.map((program) => (
            <li key={program.id}>
              <Link
                href={programHref(university.slug, program.slug)}
                className="group flex items-center gap-3 rounded-md px-3 py-2.5 transition-colors hover:bg-sunken"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium text-ink">
                    {program.shortName ?? program.name}
                  </span>
                  {program.shortName ? (
                    <span className="block truncate text-xs text-ink-muted">
                      {program.name}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 text-right text-xs text-ink-muted">
                  {termSystemLabel(program.termSystem)}
                  <span className="font-mono tabular">
                    {" · "}
                    {termCountLabel(program.termSystem, program.termCount)}
                  </span>
                </span>
                <CaretRight
                  size={14}
                  aria-hidden
                  className="shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

export function UniversityGrid({
  universities,
}: {
  universities: University[];
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {universities.map((university) => (
        <UniversityCard key={university.id} university={university} />
      ))}
    </div>
  );
}

export function UniversityGridSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div className="grid gap-4 md:grid-cols-2" aria-hidden>
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="rounded-xl border border-line bg-surface-raised shadow-sm"
        >
          <div className="px-5 pt-5 pb-4">
            <span className="skeleton block h-5 w-48 max-w-full" />
            <span className="skeleton mt-2 block h-3.5 w-24" />
          </div>
          <div className="space-y-2 border-t border-line p-4">
            <span className="skeleton block h-9 w-full" />
            <span className="skeleton block h-9 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function UniversitiesEmpty() {
  return (
    <div className="hatch rounded-xl border border-dashed border-line-strong px-6 py-12 text-center">
      <p className="font-medium">No universities yet</p>
      <p className="mt-1 text-sm text-ink-soft">
        Universities and their courses will show up here once they are added.
      </p>
    </div>
  );
}
