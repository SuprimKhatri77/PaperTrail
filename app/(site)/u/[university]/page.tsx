import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CatalogBar } from "@/components/shell/catalog-bar";
import { formatCompact } from "@/components/site/dashboard";
import { pageUrls, placeRobots } from "@/components/site/page-meta";
import { PageTitle, SitePage, StatStrip } from "@/components/site/page";
import { activityRail, SitePageSkeleton } from "@/components/site/skeletons";
import { PlaceActivity, RailLinks, RailSection } from "@/components/site/rail";
import { writerFormat } from "@/components/site/writer-strip";
import { Badge } from "@/components/ui/badge";
import { type ColumnSkeleton, TableSkeleton, ToolbarSkeleton } from "@/components/ui/skeletons";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Pagination } from "@/components/ui/pagination";
import { programHref, universitiesHref, universityHref } from "@/lib/catalog/paths";
import { getCatalogCounts, getUniversity, noCounts, sumCounts } from "@/lib/catalog/queries";
import { programLevelLabel, termSystemLabel } from "@/lib/catalog/terms";
import { universities as formats, offersKind, writerHref } from "@/lib/project-docs/universities";
import { matchesWords, pageParam, param, type SearchParams, slicePage } from "@/lib/list-params";

export async function generateMetadata({ params }: PageProps<"/u/[university]">): Promise<Metadata> {
  const { university: slug } = await params;
  const [university, counts] = await Promise.all([getUniversity(slug), getCatalogCounts()]);
  if (!university) notFound();
  const names = university.programs.map((program) => program.shortName ?? program.name);
  const name = university.shortName ? `${university.name} (${university.shortName})` : university.name;
  return {
    title: `${name} old questions and notes`,
    description: names.length
      ? `Old questions (past papers) and notes for ${names.slice(0, 6).join(", ")} and more at ${university.name}, sorted by semester and subject.`
      : `Old questions (past papers) and notes at ${university.name}, sorted by semester and subject.`,
    ...pageUrls(universityHref(university.slug), { ownCard: true }),
    robots: placeRobots(sumCounts(university.programs.map((program) => counts.programs[program.id]))),
  };
}

export default function UniversityPage({ params, searchParams }: PageProps<"/u/[university]">) {
  return (
    <Suspense
      fallback={
        <SitePageSkeleton
          crumbs={[{ label: "Universities", href: universitiesHref }, null]}
          meta={2}
          description
          stats={["Programs", "Subjects", "Question papers", "Notes", "Views"]}
          rail={[{ title: "Programs", kind: "links", rows: 3 }, ...activityRail]}
        >
          <ToolbarSkeleton placeholder="Search programs" filters={["Level", "System"]} />
          <TableSkeleton columns={programColumns} rows={3} minWidth={760} />
        </SitePageSkeleton>
      }
    >
      <UniversityDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const programColumns: ColumnSkeleton[] = [
  { label: "Program", bar: "w-56" },
  { label: "Level", className: "w-28", bar: "w-16" },
  { label: "System", className: "w-32", bar: "w-20" },
  { label: "Terms", num: true, className: "w-20", bar: "w-4" },
  { label: "Subjects", num: true, className: "w-24", bar: "w-5" },
  { label: "Papers", num: true, className: "w-24", bar: "w-5" },
  { label: "Notes", num: true, className: "w-24", bar: "w-5" },
];

async function UniversityDetail({
  params,
  searchParams,
}: {
  params: PageProps<"/u/[university]">["params"];
  searchParams: Promise<SearchParams>;
}) {
  const [{ university: slug }, query] = await Promise.all([params, searchParams]);
  const [university, counts] = await Promise.all([getUniversity(slug), getCatalogCounts()]);
  if (!university) notFound();

  const countsOf = (id: string) => counts.programs[id] ?? noCounts;
  const totals = sumCounts(university.programs.map((program) => counts.programs[program.id]));
  const programCount = university.programs.length;
  // The programs whose project proposal and report the writer has a format for.
  const writable = university.programs.flatMap((program) => writerFormat(university, program) ?? []);

  // A university's programs come with it (cached); search, filters and
  // pages apply here on the server, from the URL.
  const q = param(query, "q");
  const level = param(query, "level");
  const system = param(query, "system");
  const page = pageParam(query);
  const matching = university.programs.filter(
    (program) =>
      matchesWords(q, program.name, program.shortName) &&
      (!level || program.level === level) &&
      (!system || program.termSystem === system),
  );
  const shown = slicePage(matching, page);

  return (
    <SitePage
      crumbs={[{ label: "Universities", href: universitiesHref }, { label: university.name }]}
      bar={<CatalogBar place={{ kind: "university", university: university.slug }} />}
      rail={
        <>
          {programCount > 0 ? (
            <RailSection title="Programs">
              <RailLinks
                links={university.programs.map((program) => ({
                  href: programHref(university.slug, program.slug),
                  label: program.shortName ?? program.name,
                  meta: countsOf(program.id).papers + countsOf(program.id).notes,
                }))}
              />
            </RailSection>
          ) : null}
          {writable.length ? (
            <RailSection title="Proposal & report">
              {/* Not prefetched: they carry a query (see writerHref). */}
              <RailLinks
                links={writable.flatMap((format) => [
                  {
                    href: writerHref(format) as Route,
                    label: `Write a ${formats[format].programme} project`,
                    prefetch: false as const,
                  },
                  ...(offersKind(format, "internship")
                    ? [
                        {
                          href: writerHref(format, "internship") as Route,
                          label: `Write a ${formats[format].programme} internship report`,
                          prefetch: false as const,
                        },
                      ]
                    : []),
                ])}
              />
            </RailSection>
          ) : null}
          <PlaceActivity
            where={{ kind: "university", university: university.slug }}
            place={university.shortName ?? university.name}
          />
        </>
      }
    >
      <PageTitle
        title={university.name}
        description={university.description ?? university.location}
        meta={
          <>
            {university.shortName ? <Badge mono>{university.shortName}</Badge> : null}
            {university.description && university.location ? <Badge>{university.location}</Badge> : null}
            <Badge>
              {programCount} {programCount === 1 ? "program" : "programs"}
            </Badge>
          </>
        }
      />
      <StatStrip
        items={[
          { label: "Programs", value: programCount },
          { label: "Subjects", value: totals.subjects },
          { label: "Question papers", value: formatCompact(totals.papers) },
          { label: "Notes", value: formatCompact(totals.notes) },
          { label: "Views", value: formatCompact(totals.views) },
        ]}
      />

      {programCount === 0 ? (
        <EmptyState title="No programs yet" description="No programs have been added for this university yet." />
      ) : (
        <>
          <ListToolbar
            params={query}
            total={matching.length}
            noun={["program", "programs"]}
            placeholder="Search programs"
            filters={[
              {
                key: "level",
                label: "Level",
                allLabel: "Any level",
                options: distinct(university.programs.map((program) => program.level)).map((level) => ({
                  value: level,
                  label: programLevelLabel[level],
                })),
              },
              {
                key: "system",
                label: "System",
                allLabel: "Any system",
                options: distinct(university.programs.map((program) => program.termSystem)).map((system) => ({
                  value: system,
                  label: termSystemLabel(system),
                })),
              },
            ]}
          />
          {shown.length === 0 ? (
            <EmptyState title="No programs match" description="Try fewer words, or another filter." />
          ) : (
            <DataTable minWidth={760}>
              <thead>
                <tr>
                  <Th>Program</Th>
                  <Th className="w-28">Level</Th>
                  <Th className="w-32">System</Th>
                  <NumTh className="w-20">Terms</NumTh>
                  <NumTh className="w-24">Subjects</NumTh>
                  <NumTh className="w-24">Papers</NumTh>
                  <NumTh className="w-24">Notes</NumTh>
                </tr>
              </thead>
              <tbody>
                {shown.map((program) => (
                  <Tr key={program.id}>
                    <Td>
                      <Link href={programHref(university.slug, program.slug)} className={rowLinkClasses}>
                        {program.shortName ?? program.name}
                      </Link>
                      {program.shortName ? <span className="ml-2 text-ink-muted">{program.name}</span> : null}
                    </Td>
                    <Td className="text-ink-muted">{programLevelLabel[program.level]}</Td>
                    <Td className="text-ink-muted">{termSystemLabel(program.termSystem)}</Td>
                    <NumTd>{program.termCount}</NumTd>
                    <NumTd>{countsOf(program.id).subjects}</NumTd>
                    <NumTd>{countsOf(program.id).papers}</NumTd>
                    <NumTd>{countsOf(program.id).notes}</NumTd>
                  </Tr>
                ))}
              </tbody>
            </DataTable>
          )}
          <Pagination pathname={universityHref(university.slug)} params={query} page={page} total={matching.length} />
        </>
      )}
    </SitePage>
  );
}

function distinct<T>(values: T[]) {
  return [...new Set(values)];
}
