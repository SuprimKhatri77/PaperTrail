import type { Metadata, Route } from "next";
import { Suspense } from "react";

import { ListEmpty, shortDate, subjectPlaceLabel } from "@/components/admin/list";
import { AdminPage, PageTitle } from "@/components/admin/page";
import { type ColumnSkeleton, PageSkeleton, TableSkeleton, ToolbarSkeleton } from "@/components/admin/skeletons";
import { ArrowLink } from "@/components/ui/arrow-link";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Pagination } from "@/components/ui/pagination";
import { DataTable, NumTd, NumTh, Td, Th, Tr } from "@/components/ui/table";
import { listPaperRequestsForAdmin } from "@/lib/admin/request-queries";
import { requireAdmin } from "@/lib/auth/session";
import { pageParam, param, type SearchParams } from "@/lib/list-params";

export const metadata: Metadata = { title: "Requests" };

const pathname = "/admin/requests";
const crumbs = [{ label: "Requests" }];
const head = {
  title: "Requests",
  description:
    "Question papers students asked for, most wanted first. A request goes away once a paper covering its year is published; “Any year” (a subject with no papers) once any paper is.",
};
const search = "Search by subject or place, e.g. bca micro";
const columns: ColumnSkeleton[] = [
  { label: "Subject", bar: "w-36" },
  { label: "Where", bar: "w-44" },
  { label: "Year", bar: "w-12" },
  { label: "Asked", num: true, bar: "w-6" },
  { label: "Last asked", num: true, bar: "w-20" },
  { label: "", bar: "w-16" },
];

export default function RequestsPage({ searchParams }: PageProps<"/admin/requests">) {
  return (
    <Suspense
      fallback={
        <PageSkeleton crumbs={crumbs} {...head}>
          <ToolbarSkeleton placeholder={search} />
          <TableSkeleton minWidth={760} rows={8} columns={columns} />
        </PageSkeleton>
      }
    >
      <Requests searchParams={searchParams} />
    </Suspense>
  );
}

async function Requests({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const params = await searchParams;
  const q = param(params, "q");
  const page = pageParam(params);
  const { rows, total } = await listPaperRequestsForAdmin({ q, page });

  return (
    <AdminPage crumbs={crumbs}>
      <PageTitle {...head} />
      <ListToolbar params={params} total={total} noun={["request", "requests"]} placeholder={search} />
      {rows.length === 0 ? (
        <ListEmpty
          filtered={Boolean(q)}
          pathname={pathname}
          noun="requests"
          title="Nobody's waiting on anything"
          description="When a student taps “Request it” under a subject's missing years, or “Request papers” on a subject with none, it's counted here."
        />
      ) : (
        <DataTable minWidth={760}>
          <thead>
            <tr>
              <Th>Subject</Th>
              <Th>Where</Th>
              <Th>Year</Th>
              <NumTh>Asked</NumTh>
              <NumTh>Last asked</NumTh>
              <Th>
                <span className="sr-only">Upload</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={`${row.subject.id}-${row.year ?? "any"}`}>
                <Td className="max-w-64 truncate font-medium text-ink">{row.subject.name}</Td>
                <Td className="max-w-64 truncate text-ink-soft">{subjectPlaceLabel(row)}</Td>
                <Td className="tabular font-mono text-[12px] text-ink">
                  {row.year ?? <span className="text-ink-muted">Any year</span>}
                </Td>
                <NumTd>{row.count.toLocaleString("en")}</NumTd>
                <NumTd className="whitespace-nowrap">{shortDate(row.lastRequestedAt)}</NumTd>
                <Td className="text-right">
                  {row.year === null ? (
                    <ArrowLink href={`/admin/resources/new?subject=${row.subject.id}` as Route}>
                      Upload a paper
                    </ArrowLink>
                  ) : (
                    <ArrowLink href={`/admin/resources/new?subject=${row.subject.id}&year=${row.year}` as Route}>
                      Upload {row.year}
                    </ArrowLink>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </DataTable>
      )}
      <Pagination pathname={pathname} params={params} page={page} total={total} />
    </AdminPage>
  );
}
