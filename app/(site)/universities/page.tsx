import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PageTitle, SitePage } from "@/components/site/page";
import { Badge } from "@/components/ui/badge";
import { DataTable, EmptyState, rowLinkClasses, Td, Th, TableSkeleton, Tr } from "@/components/ui/table";
import { FilterTable } from "@/components/ui/table-filter";
import { programHref, universityHref } from "@/lib/catalog/paths";
import { listUniversities } from "@/lib/catalog/queries";

const description = "Pick your university and course to find past question papers and notes for every semester or year.";

export const metadata: Metadata = { title: "Universities", description };

export default function UniversitiesPage() {
  return (
    <SitePage crumbs={[{ label: "Universities" }]}>
      <PageTitle title="Universities" description={description} />
      <Suspense fallback={<TableSkeleton rows={3} columns={3} />}>
        <Universities />
      </Suspense>
    </SitePage>
  );
}

async function Universities() {
  const universities = await listUniversities();
  if (universities.length === 0) {
    return (
      <EmptyState
        title="No universities yet"
        description="Universities and their courses will show up here once they are added."
      />
    );
  }

  return (
    <FilterTable total={universities.length} noun={["university", "universities"]} placeholder="Filter by name, location or program">
    <DataTable>
      <thead>
        <tr>
          <Th>University</Th>
          <Th className="hidden md:table-cell">Location</Th>
          <Th>Programs</Th>
        </tr>
      </thead>
      <tbody>
        {universities.map((university) => (
          <Tr
            key={university.id}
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
    </FilterTable>
  );
}
