import { PencilLine } from "@phosphor-icons/react/ssr";
import type { Route } from "next";

import { ArrowLink } from "@/components/ui/arrow-link";
import {
  formatForProgramme,
  offersKind,
  type UniversityKey,
  universities,
  writerHref,
} from "@/lib/project-docs/universities";

type Named = { slug: string; shortName?: string | null };

/** The writer's format for a catalog program, by its and its university's short names, else their slugs. */
export function writerFormat(university: Named, program: Named): UniversityKey | null {
  return (
    formatForProgramme(university.shortName ?? university.slug, program.shortName ?? program.slug) ??
    formatForProgramme(university.slug, program.slug)
  );
}

/**
 * On a program's page, when the writer has its format: the project proposal and report, a click away, opening on
 * that format. A strip under the stats, like the rest of the page.
 */
export function WriterStrip({ format }: { format: UniversityKey }) {
  const { name, programme } = universities[format];
  const internship = offersKind(format, "internship");
  return (
    <aside
      aria-label="Project proposal and report"
      className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line px-4 py-3"
    >
      {/* A real basis, not flex-1's 0%: below about 16rem beside the links, they wrap under it. */}
      <div className="flex min-w-0 flex-[1_1_16rem] items-start gap-3">
        <PencilLine size={16} aria-hidden className="mt-0.5 shrink-0 text-ink-muted" />
        <p className="min-w-0 text-[13px] leading-relaxed text-ink-soft">
          <span className="font-medium text-ink">Writing your {programme} project?</span> Write the proposal and the
          report{internship ? ", or the internship report," : ""} in {name}&rsquo;s {programme} format, then download a
          PDF or a Word file.
        </p>
      </div>
      {/* Not prefetched: they carry a query (see writerHref). */}
      <div className="flex shrink-0 gap-5 pl-7 text-[13px] sm:pl-0">
        <ArrowLink href={writerHref(format, "proposal") as Route} prefetch={false}>
          Proposal
        </ArrowLink>
        <ArrowLink href={writerHref(format, "report") as Route} prefetch={false}>
          Report
        </ArrowLink>
        {internship ? (
          <ArrowLink href={writerHref(format, "internship") as Route} prefetch={false}>
            Internship
          </ArrowLink>
        ) : null}
      </div>
    </aside>
  );
}
