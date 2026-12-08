import { ArrowSquareOut } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageTitle, SitePage, SitePageSkeleton } from "@/components/site/page";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, TableSkeleton, Td, Th, Tr } from "@/components/ui/table";
import { FilterTable } from "@/components/ui/table-filter";
import { programHref, universitiesHref } from "@/lib/catalog/paths";
import { getUniversity } from "@/lib/catalog/queries";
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
        <SitePageSkeleton>
          <TableSkeleton rows={3} columns={4} />
        </SitePageSkeleton>
      }
    >
      <UniversityDetail params={params} />
    </Suspense>
  );
}

async function UniversityDetail({ params }: { params: PageProps<"/u/[university]">["params"] }) {
  const { university: slug } = await params;
  const university = await getUniversity(slug);
  if (!university) notFound();

  const programCount = university.programs.length;

  return (
    <SitePage
      crumbs={[{ label: "Universities", href: universitiesHref }, { label: university.name }]}
      actions={
        university.website ? (
          <a
            href={university.website}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClasses({ variant: "secondary", size: "sm" })}
          >
            Official website
            <ArrowSquareOut size={14} aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : null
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

      {programCount === 0 ? (
        <EmptyState title="No programs yet" description="No programs have been added for this university yet." />
      ) : (
        <FilterTable total={programCount} noun={["program", "programs"]} placeholder="Filter by program name">
        <DataTable minWidth={520}>
          <thead>
            <tr>
              <Th>Program</Th>
              <Th>Level</Th>
              <Th>System</Th>
              <NumTh className="w-24">Terms</NumTh>
            </tr>
          </thead>
          <tbody>
            {university.programs.map((program) => (
              <Tr key={program.id} data-search={[program.name, program.shortName].filter(Boolean).join(" ").toLowerCase()}>
                <Td>
                  <Link href={programHref(university.slug, program.slug)} className={rowLinkClasses}>
                    {program.shortName ?? program.name}
                  </Link>
                  {program.shortName ? <span className="ml-2 text-ink-muted">{program.name}</span> : null}
                </Td>
                <Td className="text-ink-muted">{programLevelLabel[program.level]}</Td>
                <Td className="text-ink-muted">{termSystemLabel(program.termSystem)}</Td>
                <NumTd>{program.termCount}</NumTd>
              </Tr>
            ))}
          </tbody>
        </DataTable>
        </FilterTable>
      )}
    </SitePage>
  );
}
