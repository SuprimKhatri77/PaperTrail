import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { formatCompact } from "@/components/site/dashboard";
import { PageTitle, SitePage, SitePageSkeleton, StatStrip } from "@/components/site/page";
import { PlaceActivity, RailLinks, RailSection } from "@/components/site/rail";
import { Badge } from "@/components/ui/badge";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, TableSkeleton, Td, Th, Tr } from "@/components/ui/table";
import { FilterTable } from "@/components/ui/table-filter";
import { programHref, universitiesHref } from "@/lib/catalog/paths";
import { getCatalogCounts, getUniversity, noCounts, sumCounts } from "@/lib/catalog/queries";
import { programLevelLabel, termSystemLabel } from "@/lib/catalog/terms";

export async function generateMetadata({
  params,
}: PageProps<"/u/[university]">): Promise<Metadata> {
  const { university: slug } = await params;
  const university = await getUniversity(slug);
  if (!university) notFound();
  const names = university.programs.map((program) => program.shortName ?? program.name);
  return {
    title: university.name,
    description: names.length
      ? `Question papers and notes for ${names.slice(0, 6).join(", ")} and more at ${university.name}.`
      : `Question papers and notes at ${university.name}.`,
  };
}

export default function UniversityPage({ params }: PageProps<"/u/[university]">) {
  return (
    <Suspense
      fallback={
        <SitePageSkeleton rail>
          <TableSkeleton rows={3} columns={7} />
        </SitePageSkeleton>
      }
    >
      <UniversityDetail params={params} />
    </Suspense>
  );
}

async function UniversityDetail({ params }: { params: PageProps<"/u/[university]">["params"] }) {
  const { university: slug } = await params;
  const [university, counts] = await Promise.all([getUniversity(slug), getCatalogCounts()]);
  if (!university) notFound();

  const countsOf = (id: string) => counts.programs[id] ?? noCounts;
  const totals = sumCounts(university.programs.map((program) => counts.programs[program.id]));
  const programCount = university.programs.length;

  return (
    <SitePage
      crumbs={[{ label: "Universities", href: universitiesHref }, { label: university.name }]}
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
        <FilterTable
          total={programCount}
          noun={["program", "programs"]}
          placeholder="Filter by program name"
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
        >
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
            {university.programs.map((program) => (
              <Tr
                key={program.id}
                data-search={[program.name, program.shortName].filter(Boolean).join(" ").toLowerCase()}
                data-f-level={program.level}
                data-f-system={program.termSystem}
              >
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
        </FilterTable>
      )}
    </SitePage>
  );
}

function distinct<T>(values: T[]) {
  return [...new Set(values)];
}
