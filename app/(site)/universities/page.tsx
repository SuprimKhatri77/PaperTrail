import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PageTitle, SitePage } from "@/components/site/page";
import { PlaceActivity } from "@/components/site/rail";
import { Badge } from "@/components/ui/badge";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, Td, Th, TableSkeleton, Tr } from "@/components/ui/table";
import { FilterTable } from "@/components/ui/table-filter";
import { programHref, universityHref } from "@/lib/catalog/paths";
import { getCatalogCounts, listUniversities, sumCounts } from "@/lib/catalog/queries";

const description = "Pick your university and course to find past question papers and notes for every semester or year.";

export const metadata: Metadata = { title: "Universities", description };

export default function UniversitiesPage() {
  return (
    <SitePage crumbs={[{ label: "Universities" }]} rail={<PlaceActivity where={null} />}>
      <PageTitle title="Universities" description={description} />
      <Suspense fallback={<TableSkeleton rows={4} columns={6} />}>
        <Universities />
      </Suspense>
    </SitePage>
  );
}

async function Universities() {
  const [universities, counts] = await Promise.all([listUniversities(), getCatalogCounts()]);
  if (universities.length === 0) {
    return (
      <EmptyState
        title="No universities yet"
        description="Universities and their courses will show up here once they are added."
      />
    );
  }

  return (
    <FilterTable
      total={universities.length}
      noun={["university", "universities"]}
      placeholder="Filter by name, location or program"
      filters={[
        {
          key: "program",
          label: "Program",
          allLabel: "Any program",
          // Programs by short name: "BCA" is offered by several universities.
          options: [...new Set(universities.flatMap((university) => university.programs.map(programLabel)))]
            .sort()
            .map((label) => ({ value: label, label })),
        },
      ]}
    >
    <DataTable minWidth={720}>
      <thead>
        <tr>
          <Th>University</Th>
          <Th className="hidden md:table-cell">Location</Th>
          <Th>Programs</Th>
          <NumTh className="w-24">Subjects</NumTh>
          <NumTh className="w-24">Papers</NumTh>
          <NumTh className="w-24">Notes</NumTh>
        </tr>
      </thead>
      <tbody>
        {universities.map((university) => {
          const totals = sumCounts(university.programs.map((program) => counts.programs[program.id]));
          return (
          <Tr
            key={university.id}
            data-f-program={university.programs.map(programLabel).join("|")}
            data-search={[university.name, university.shortName, university.location, ...university.programs.flatMap((program) => [program.name, program.shortName])]
              .filter(Boolean)
              .join(" ")
              .toLowerCase()}
          >
            <Td>
              <Link href={universityHref(university.slug)} className={rowLinkClasses}>
                {university.name}
              </Link>
              {university.shortName ? (
                <span className="ml-2 font-mono text-xs text-ink-muted">{university.shortName}</span>
              ) : null}
            </Td>
            <Td className="hidden text-ink-muted md:table-cell">{university.location ?? "—"}</Td>
            <Td>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {university.programs.map((program) => (
                  // Above the row link overlay so each program is its own link.
                  <Link key={program.id} href={programHref(university.slug, program.slug)} className="relative z-10">
                    <Badge className="transition-colors hover:text-ink">
                      {program.shortName ?? program.name}
                    </Badge>
                  </Link>
                ))}
              </div>
            </Td>
            <NumTd>{totals.subjects}</NumTd>
            <NumTd>{totals.papers}</NumTd>
            <NumTd>{totals.notes}</NumTd>
          </Tr>
          );
        })}
      </tbody>
    </DataTable>
    </FilterTable>
  );
}

function programLabel(program: { shortName: string | null; name: string }) {
  return program.shortName ?? program.name;
}
