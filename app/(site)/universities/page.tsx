import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PageTitle, SitePage } from "@/components/site/page";
import { PlaceActivity } from "@/components/site/rail";
import { Badge } from "@/components/ui/badge";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Bone, type ColumnSkeleton, TableSkeleton, ToolbarSkeleton } from "@/components/ui/skeletons";
import { Pagination } from "@/components/ui/pagination";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { pageUrls } from "@/components/site/page-meta";
import { programHref, universitiesHref, universityHref } from "@/lib/catalog/paths";
import { getCatalogCounts, listProgramLabels, listUniversityPage, sumCounts } from "@/lib/catalog/queries";
import { pageParam, param, type SearchParams } from "@/lib/list-params";

const description =
  "Pick your university and course to find past question papers and notes for every semester or year.";

export const metadata: Metadata = {
  title: "Universities",
  description,
  ...pageUrls(universitiesHref, { ownCard: true }),
};

export default function UniversitiesPage({ searchParams }: PageProps<"/universities">) {
  return (
    <SitePage crumbs={[{ label: "Universities" }]} rail={<PlaceActivity where={null} />}>
      <PageTitle title="Universities" description={description} />
      <Suspense
        fallback={
          <>
            <ToolbarSkeleton placeholder="Search by university or program" filters={["Program"]} />
            <PhoneListSkeleton rows={4} />
            <div className="max-sm:hidden">
              <TableSkeleton columns={columns} rows={4} minWidth={720} />
            </div>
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
        <>
          <PhoneList rows={rows} counts={counts} />
          <DataTable minWidth={720} className="max-sm:hidden">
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
        </>
      )}
      <Pagination pathname={universitiesHref} params={params} page={page} total={total} />
    </>
  );
}

type UniversityRow = Awaited<ReturnType<typeof listUniversityPage>>["rows"][number];
type CatalogCounts = Awaited<ReturnType<typeof getCatalogCounts>>;

/**
 * Phones get a list instead of the table: in two narrow columns the names wrapped, "No papers yet" sat under
 * them and the table scrolled sideways. Each university takes the full width, its programs on the lines below.
 */
function PhoneList({ rows, counts }: { rows: UniversityRow[]; counts: CatalogCounts }) {
  return (
    <ul className="divide-y divide-line border-b border-line sm:hidden">
      {rows.map((university) => {
        const totals = sumCounts(university.programs.map((item) => counts.programs[item.id]));
        return (
          <li key={university.id} className="px-4 py-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="min-w-0">
                <Link
                  href={universityHref(university.slug)}
                  className="text-[15px] font-medium text-ink hover:underline"
                >
                  {university.name}
                </Link>
                {university.shortName ? (
                  <span className="ml-2 font-mono text-xs text-ink-muted">{university.shortName}</span>
                ) : null}
              </p>
            </div>
            <p className="tabular mt-1 font-mono text-[11px] text-ink-muted">
              {university.programs.length} {university.programs.length === 1 ? "program" : "programs"} ·{" "}
              {university.items === 0 ? "No papers yet" : `${totals.papers} papers · ${totals.notes} notes`}
            </p>
            {university.programs.length ? (
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 text-[13px]">
                {university.programs.map((item) => (
                  <Link key={item.id} href={programHref(university.slug, item.slug)}>
                    <Badge className="transition-colors hover:text-ink">{item.shortName ?? item.name}</Badge>
                  </Link>
                ))}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function PhoneListSkeleton({ rows }: { rows: number }) {
  return (
    <ul aria-hidden className="divide-y divide-line border-b border-line sm:hidden">
      {Array.from({ length: rows }, (_, index) => (
        <li key={index} className="space-y-2 px-4 py-3.5">
          <Bone className="h-3.5 w-48" />
          <Bone className="h-2.5 w-28" />
          <span className="flex gap-3">
            <Bone className="w-10" />
            <Bone className="w-10" />
            <Bone className="w-16" />
          </span>
        </li>
      ))}
    </ul>
  );
}
