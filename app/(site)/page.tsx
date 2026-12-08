import { MagnifyingGlass } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { Suspense } from "react";

import { JsonLd } from "@/components/site/json-ld";
import { PageBody, PageTitle, Panel, SitePage } from "@/components/site/page";
import { Badge } from "@/components/ui/badge";
import { StatCard, StatCardSkeleton } from "@/components/ui/card";
import { Kbd } from "@/components/ui/kbd";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, TableSkeleton, Td, Th, Tr } from "@/components/ui/table";
import {
  classesHref,
  classHref,
  programHref,
  resourceHref,
  subjectPathOf,
  universitiesHref,
  universityHref,
} from "@/lib/catalog/paths";
import { papersHref } from "@/lib/catalog/explore";
import { getCatalogStats, listRecentResources, listSchoolClasses, listUniversities } from "@/lib/catalog/queries";
import { termLabel } from "@/lib/catalog/terms";
import { absoluteUrl } from "@/lib/site";

// Lets search engines offer a search box for the site in results.
const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "PaperTrail",
  url: absoluteUrl("/"),
  potentialAction: {
    "@type": "SearchAction",
    target: `${absoluteUrl("/search")}?q={search_term_string}`,
    "query-input": "required name=search_term_string",
  },
};

const viewAllClasses = "text-xs text-ink-muted transition-colors hover:text-ink";

export default function HomePage() {
  return (
    <SitePage crumbs={[{ label: "Overview" }]}>
      <JsonLd data={websiteJsonLd} />
      <PageTitle
        title="Overview"
        description="Past question papers and notes, by university course and school class."
      />

      <PageBody>
      <Suspense fallback={<StatsSkeleton />}>
        <Stats />
      </Suspense>

      <form action="/search" role="search" className="relative">
        <label htmlFor="home-search" className="sr-only">
          Search papers and notes
        </label>
        <MagnifyingGlass
          size={15}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted"
        />
        <input
          id="home-search"
          name="q"
          type="search"
          placeholder="Search subjects, papers and notes"
          autoComplete="off"
          className="h-9 w-full rounded-md border border-line-strong bg-paper pr-14 pl-9 font-mono text-xs text-ink transition-[border-color,box-shadow] duration-150 placeholder:text-ink-faint hover:border-ink/30 focus-visible:border-ink/40 focus-visible:ring-3 focus-visible:ring-ink/10 focus-visible:outline-none"
        />
        <span aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 sm:block">
          <Kbd>⌘K</Kbd>
        </span>
      </form>

      <Panel
        title="Recently added"
        description="The newest papers and notes"
        actions={
          <Link href={papersHref} className={viewAllClasses}>
            View all<span className="sr-only"> papers and notes</span>
          </Link>
        }
      >
        <Suspense fallback={<TableSkeleton rows={5} columns={4} />}>
          <Recent />
        </Suspense>
      </Panel>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel
          title="Universities"
          actions={
            <Link href={universitiesHref} className={viewAllClasses}>
              View all<span className="sr-only"> universities</span>
            </Link>
          }
        >
          <Suspense fallback={<TableSkeleton rows={3} columns={2} />}>
            <Universities />
          </Suspense>
        </Panel>
        <Panel
          title="School"
          actions={
            <Link href={classesHref} className={viewAllClasses}>
              View all<span className="sr-only"> school classes</span>
            </Link>
          }
        >
          <Suspense fallback={<TableSkeleton rows={3} columns={2} />}>
            <Classes />
          </Suspense>
        </Panel>
      </div>
      </PageBody>
    </SitePage>
  );
}

const statsGrid = "grid grid-cols-2 gap-4 md:grid-cols-4";

async function Stats() {
  const stats = await getCatalogStats();
  return (
    <div className={statsGrid}>
      <StatCard label="Papers" value={stats.papers} />
      <StatCard label="Notes" value={stats.notes} />
      <StatCard label="Subjects" value={stats.subjects} />
      <StatCard label="Universities" value={stats.universities} />
    </div>
  );
}

function StatsSkeleton() {
  return (
    <div className={statsGrid}>
      {Array.from({ length: 4 }, (_, index) => (
        <StatCardSkeleton key={index} />
      ))}
    </div>
  );
}

async function Universities() {
  const universities = await listUniversities();
  if (universities.length === 0) {
    return <EmptyState title="No universities yet" description="Universities and their courses will show up here." />;
  }
  return (
    <DataTable minWidth={320}>
      <thead>
        <tr>
          <Th>University</Th>
          <Th>Programs</Th>
        </tr>
      </thead>
      <tbody>
        {universities.map((university) => (
          <Tr key={university.id}>
            <Td>
              <Link href={universityHref(university.slug)} className={rowLinkClasses}>
                {university.shortName ?? university.name}
              </Link>
            </Td>
            <Td>
              <div className="flex flex-wrap gap-1">
                {university.programs.map((program) => (
                  // Above the row link overlay so each program is its own link.
                  <Link key={program.id} href={programHref(university.slug, program.slug)} className="relative z-10">
                    <Badge className="transition-colors hover:border-line-strong hover:text-ink">
                      {program.shortName ?? program.name}
                    </Badge>
                  </Link>
                ))}
              </div>
            </Td>
          </Tr>
        ))}
      </tbody>
    </DataTable>
  );
}

async function Classes() {
  const classes = await listSchoolClasses();
  if (classes.length === 0) {
    return <EmptyState title="No school classes yet" description="Classes and their subjects will show up here." />;
  }
  return (
    <DataTable minWidth={320}>
      <thead>
        <tr>
          <Th>Class</Th>
          <NumTh className="w-24">Subjects</NumTh>
        </tr>
      </thead>
      <tbody>
        {classes.map((schoolClass) => (
          <Tr key={schoolClass.id}>
            <Td>
              <Link href={classHref(schoolClass.slug)} className={rowLinkClasses}>
                {schoolClass.name}
              </Link>
            </Td>
            <NumTd>{schoolClass.subjectCount}</NumTd>
          </Tr>
        ))}
      </tbody>
    </DataTable>
  );
}

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

async function Recent() {
  const rows = await listRecentResources(8);
  const items = rows.flatMap((row) => {
    const path = subjectPathOf(row);
    return path ? [{ row, href: resourceHref(path, row.slug) }] : [];
  });
  if (items.length === 0) {
    return <EmptyState title="Nothing published yet" description="New papers and notes will appear here." />;
  }

  return (
    <DataTable minWidth={640}>
      <thead>
        <tr>
          <Th>Title</Th>
          <Th className="hidden md:table-cell">Subject</Th>
          <Th>Kind</Th>
          <NumTh className="w-32">Added</NumTh>
        </tr>
      </thead>
      <tbody>
        {items.map(({ row, href }) => {
          const parent = row.university
            ? [row.university.shortName, row.program?.shortName ?? row.program?.name]
            : [row.schoolClass?.name];
          const context = [
            ...parent,
            row.program && row.subject.term !== null ? termLabel(row.program.termSystem, row.subject.term) : null,
            row.subject.name,
          ].filter(Boolean);
          return (
            <Tr key={row.id}>
              <Td className="max-w-72">
                <Link href={href} className={rowLinkClasses}>
                  <span className="block truncate">{row.title}</span>
                </Link>
              </Td>
              <Td className="hidden max-w-80 text-ink-muted md:table-cell">
                <span className="block truncate">{context.join(" · ")}</span>
              </Td>
              <Td>
                <Badge>{row.kind === "note" ? "Note" : "Paper"}</Badge>
              </Td>
              <NumTd className="whitespace-nowrap">
                {row.publishedAt ? (
                  <time dateTime={row.publishedAt.toISOString()}>{dateFormat.format(row.publishedAt)}</time>
                ) : (
                  "—"
                )}
              </NumTd>
            </Tr>
          );
        })}
      </tbody>
    </DataTable>
  );
}
