import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PageTitle, SitePage } from "@/components/site/page";
import { PlaceActivity } from "@/components/site/rail";
import { Badge } from "@/components/ui/badge";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { type ColumnSkeleton, TableSkeleton, ToolbarSkeleton } from "@/components/ui/skeletons";
import { Pagination } from "@/components/ui/pagination";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { pageUrls } from "@/components/site/page-meta";
import { programHref, universitiesHref, universityHref } from "@/lib/catalog/paths";
import { getCatalogCounts, listProgramLabels, listUniversityPage, sumCounts } from "@/lib/catalog/queries";
import { pageParam, param, type SearchParams } from "@/lib/list-params";

const description =
  "Pick your university and course to find past question papers and notes for every semester or year.";

export const metadata: Metadata = { title: "Universities", description, ...pageUrls(universitiesHref) };

export default function UniversitiesPage({ searchParams }: PageProps<"/universities">) {
  return (
    <SitePage crumbs={[{ label: "Universities" }]} rail={<PlaceActivity where={null} />}>
      <PageTitle title="Universities" description={description} />
      <Suspense
        fallback={
          <>
            <ToolbarSkeleton placeholder="Search by university or program" filters={["Program"]} />
            <TableSkeleton columns={columns} rows={4} minWidth={720} />
          </>
        }
      >
        <Universities searchParams={searchParams} />
      </Suspense>
    </SitePage>
  );
}

const columns: ColumnSkeleton[] = [
  { label: "University", bar: "w-44" },
  { label: "Location", className: "hidden md:table-cell", cellClassName: "hidden md:table-cell", bar: "w-28" },
  { label: "Programs", bar: "w-28" },
  { label: "Subjects", num: true, className: "w-24", bar: "w-5" },
  { label: "Papers", num: true, className: "w-24", bar: "w-6" },
  { label: "Notes", num: true, className: "w-24", bar: "w-6" },
];

/** One page of universities, searched and filtered on the server from the URL. */
async function Universities({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const q = param(params, "q");
  const program = param(params, "program");
  const page = pageParam(params);
  const [{ rows, total }, labels, counts] = await Promise.all([
    listUniversityPage({ q, program, page }),
    listProgramLabels(),
    getCatalogCounts(),
  ]);

  if (total === 0 && !q && !program) {
    return (
      <EmptyState
        title="No universities yet"
        description="Universities and their courses will show up here once they are added."
      />
    );
  }

  return (
    <>
      <ListToolbar
        params={params}
        total={total}
        noun={["university", "universities"]}
        placeholder="Search by university or program"
        filters={[
          {
            key: "program",
            label: "Program",
            allLabel: "Any program",
            // Programs by short name: "BCA" is offered by several universities.
            options: labels.map((label) => ({ value: label, label })),
          },
        ]}
      />
      {rows.length === 0 ? (
        <EmptyState title="No universities match" description="Try fewer words, or another program." />
      ) : (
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
            {rows.map((university) => {
              const totals = sumCounts(university.programs.map((item) => counts.programs[item.id]));
              return (
                <Tr key={university.id}>
                  <Td>
                    <Link href={universityHref(university.slug)} className={rowLinkClasses}>
                      {university.name}
                    </Link>
                    {university.shortName ? (
                      <span className="ml-2 font-mono text-xs text-ink-muted">{university.shortName}</span>
                    ) : null}
                    {university.items === 0 ? <Badge className="ml-3 text-ink-muted">No papers yet</Badge> : null}
                  </Td>
                  <Td className="hidden text-ink-muted md:table-cell">{university.location ?? "—"}</Td>
                  <Td>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {university.programs.map((item) => (
                        // Above the row link overlay so each program is its own link.
                        <Link key={item.id} href={programHref(university.slug, item.slug)} className="relative z-10">
                          <Badge className="transition-colors hover:text-ink">{item.shortName ?? item.name}</Badge>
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
      )}
      <Pagination pathname={universitiesHref} params={params} page={page} total={total} />
    </>
  );
}
