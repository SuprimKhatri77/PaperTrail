import { ArrowRight } from "@phosphor-icons/react/ssr";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { Mono } from "@/components/landing/frame";
import { TreeSubjectsSeed } from "@/components/shell/catalog-tree";
import { classBranches, programBranches } from "@/components/shell/tree-seed";
import { HoverGlide } from "@/components/ui/hover-glide";
import { formatCompact } from "@/components/site/dashboard";
import { type ExploreFilters, type ExploreWhere, exploreHref } from "@/lib/catalog/explore";
import { resourceHref, subjectHref, subjectPathOf, termHref } from "@/lib/catalog/paths";
import { getProgram, getSchoolClass, listPlaceActivity, type SubjectPath } from "@/lib/catalog/queries";
import { parseTermSlug, termLabel, termNumbers } from "@/lib/catalog/terms";
import type { TermSystem } from "@/lib/db/schema";
import { cn } from "@/lib/utils";

/*
 * The right rail of a public page, after langfuse.com: short blocks split by
 * hairlines. Pages pass it to <SitePage rail={…}>.
 */

/** A titled block with an optional "View all" link. */
export function RailSection({
  title,
  link,
  children,
}: {
  title: string;
  link?: { href: Route; label: string };
  children: ReactNode;
}) {
  return (
    <section className="border-b border-lp-line px-5 py-4 last:border-b-0">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-[13px] font-medium text-ink">{title}</h2>
        {link ? (
          <Link
            href={link.href}
            className="shrink-0 font-mono text-[11px] text-ink-muted underline underline-offset-2 hover:text-ink"
          >
            {link.label}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export type RailLink = {
  href: Route;
  label: string;
  meta?: ReactNode;
  current?: boolean;
  /** False for a link Next mustn't prefetch (a writer link with a query, see writerHref). */
  prefetch?: false;
};

/** A list of sibling pages (semesters, subjects) with the current one marked, like "On this page". */
export function RailLinks({ links }: { links: RailLink[] }) {
  return (
    <HoverGlide items="a[href]">
      <ul className="border-l border-lp-line">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              prefetch={link.prefetch}
              aria-current={link.current ? "page" : undefined}
              className={cn(
                "-ml-px flex items-baseline justify-between gap-3 border-l py-1.5 pl-3 text-[13px] transition-[color,border-color] duration-200",
                link.current
                  ? "border-ink text-ink"
                  : "border-transparent text-ink-muted hover:border-ink/30 hover:text-ink",
              )}
            >
              <span className="min-w-0 truncate">{link.label}</span>
              {link.meta !== undefined ? (
                <span className="tabular shrink-0 font-mono text-[11px] text-ink-muted">{link.meta}</span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </HoverGlide>
  );
}

const shortDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

function filtersFor(where: ExploreWhere | null, sort: ExploreFilters["sort"]): ExploreFilters {
  return { q: "", kind: null, where, year: null, sort, page: 1 };
}

/**
 * Most viewed and recently added papers in a place (a university, program or
 * class; null for the whole library), with a link to the explorer filtered to
 * it. `exclude` drops the paper the page is showing.
 */
export async function PlaceActivity({
  where,
  place,
  exclude,
}: {
  where: ExploreWhere | null;
  /** "in BCA", "in Class 10": appended to the block titles. */
  place?: string;
  exclude?: string;
}) {
  // One extra row each, in case the excluded paper is among them.
  const [popular, recent] = await Promise.all([
    listPlaceActivity(where, "views", 6),
    listPlaceActivity(where, "added", 5),
  ]);
  const keep = (row: { id: string }) => row.id !== exclude;
  const topRows = popular.filter(keep).slice(0, 5);
  const newRows = recent.filter(keep).slice(0, 4);
  const suffix = place ? ` in ${place}` : "";
  if (topRows.length === 0 && newRows.length === 0) {
    // A place with nothing yet still fills its rail (the page's skeleton drew one), and says how papers arrive.
    return place ? (
      <RailSection title="No papers yet">
        <p className="text-[13px] leading-relaxed text-ink-soft">
          Papers and notes{suffix} show up here once they&rsquo;re added. Have one? Open its subject and send it.
        </p>
      </RailSection>
    ) : null;
  }

  return (
    <>
      {topRows.length ? (
        <RailSection
          title={`Most viewed${suffix}`}
          link={{ href: exploreHref(filtersFor(where, "views")), label: "All" }}
        >
          <HoverGlide items="li" pad={6}>
            <ul className="grid gap-3">
              {topRows.map((row) => {
                const path = subjectPathOf(row);
                return path ? (
                  <li key={row.id}>
                    <Link
                      href={resourceHref(path, row.slug)}
                      className="block text-[13px] leading-snug text-ink-soft hover:text-ink"
                    >
                      {row.subject.name} · {row.title}
                    </Link>
                    <Mono>{formatCompact(row.viewCount)} views</Mono>
                  </li>
                ) : null;
              })}
            </ul>
          </HoverGlide>
        </RailSection>
      ) : null}
      {newRows.length ? (
        <RailSection title="Recently added" link={{ href: exploreHref(filtersFor(where, "added")), label: "All" }}>
          <HoverGlide items="li" pad={6}>
            <ul className="grid gap-3">
              {newRows.map((row) => {
                const path = subjectPathOf(row);
                return path ? (
                  <li key={row.id}>
                    <Link
                      href={resourceHref(path, row.slug)}
                      className="block text-[13px] leading-snug text-ink-soft hover:text-ink"
                    >
                      {row.subject.name} · {row.title}
                    </Link>
                    <Mono>{row.publishedAt ? shortDate.format(row.publishedAt) : "—"}</Mono>
                  </li>
                ) : null;
              })}
            </ul>
          </HoverGlide>
        </RailSection>
      ) : null}
      <div className="px-5 py-4">
        <Link
          href={exploreHref(filtersFor(where, "added"))}
          className="group inline-flex items-center gap-1.5 font-mono text-[11px] text-ink-muted transition-colors hover:text-ink"
        >
          Open in the papers explorer
          <ArrowRight size={11} aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5" />
        </Link>
      </div>
    </>
  );
}

/** Every term of a program with its subject count, the current one marked. */
export function termLinks(
  program: {
    slug: string;
    university: { slug: string };
    termSystem: TermSystem;
    termCount: number;
    subjects: { term: number | null }[];
  },
  current?: number,
): RailLink[] {
  return termNumbers(program.termCount).map((term) => ({
    href: termHref(program.university.slug, program.slug, program.termSystem, term),
    label: termLabel(program.termSystem, term),
    meta: program.subjects.filter((subject) => subject.term === term).length,
    current: term === current,
  }));
}

/**
 * The rail of a subject or paper page: the other subjects of the same term
 * (or class), then what is popular and new in the program or class. The two
 * load side by side; `place` ("BCA", "Class 10") labels the second.
 */
export function SubjectRail({ path, place, exclude }: { path: SubjectPath; place: string; exclude?: string }) {
  const where: ExploreWhere =
    path.kind === "class"
      ? { kind: "class", schoolClass: path.schoolClass }
      : { kind: "program", university: path.university, program: path.program };
  return (
    <>
      <SubjectLinks path={path} />
      <PlaceActivity where={where} place={place} exclude={exclude} />
    </>
  );
}

/** The other subjects of the same term (or class), the current one marked. */
async function SubjectLinks({ path }: { path: SubjectPath }) {
  if (path.kind === "class") {
    const schoolClass = await getSchoolClass(path.schoolClass);
    if (!schoolClass) return null;
    return (
      <RailSection title={`${schoolClass.name} subjects`}>
        <TreeSubjectsSeed branches={classBranches(schoolClass)} />
        <RailLinks
          links={schoolClass.subjects.map((subject) => ({
            href: subjectHref({ kind: "class", schoolClass: schoolClass.slug, subject: subject.slug }),
            label: subject.name,
            meta: subject.paperCount + subject.noteCount,
            current: subject.slug === path.subject,
          }))}
        />
      </RailSection>
    );
  }

  const program = await getProgram(path.university, path.program);
  if (!program) return null;
  const term = parseTermSlug(program.termSystem, program.termCount, path.term);
  if (term === null) return null;
  return (
    <RailSection title={`${termLabel(program.termSystem, term)} subjects`}>
      <TreeSubjectsSeed branches={programBranches(program, term)} />
      <RailLinks
        links={program.subjects
          .filter((subject) => subject.term === term)
          .map((subject) => ({
            href: subjectHref({ ...path, subject: subject.slug }),
            label: subject.name,
            meta: subject.paperCount + subject.noteCount,
            current: subject.slug === path.subject,
          }))}
      />
    </RailSection>
  );
}

/** How a subject's program or class is named in the rail: "BCA", "Class 10". */
export function placeOfSubject(subject: {
  program?: { name: string; shortName: string | null } | null;
  schoolClass?: { name: string } | null;
}) {
  if (subject.program) return subject.program.shortName ?? subject.program.name;
  return subject.schoolClass?.name ?? "";
}
