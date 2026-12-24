import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ListEmpty, shortDate } from "@/components/admin/list";
import { AdminPage, PageTitle } from "@/components/admin/page";
import { type ColumnSkeleton, PageSkeleton, TableSkeleton, ToolbarSkeleton } from "@/components/admin/skeletons";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Pagination } from "@/components/ui/pagination";
import { DataTable, NumTd, NumTh, Td, Th, Tr } from "@/components/ui/table";
import { type AdminCatalogEditRow, listCatalogEditsForAdmin } from "@/lib/admin/edit-queries";
import { requireAdmin } from "@/lib/auth/session";
import { pageParam, param, type SearchParams } from "@/lib/list-params";

export const metadata: Metadata = { title: "Agent edits" };

const pathname = "/admin/edits";
const crumbs = [{ label: "Agent edits" }];
const head = {
  title: "Agent edits",
  description:
    "Live changes your agent made through the MCP server, newest first, with the reason it gave. Change anything back from the paper's or subject's page.",
};
const search = "Search by reason, paper or subject";
const columns: ColumnSkeleton[] = [
  { label: "What", bar: "w-44" },
  { label: "Changes", bar: "w-56" },
  { label: "Reason", bar: "w-48" },
  { label: "By", bar: "w-20" },
  { label: "When", num: true, bar: "w-20" },
];

const fieldLabels: Record<string, string> = {
  title: "Title",
  year: "Year",
  yearFrom: "From year",
  examLabel: "Exam label",
  description: "Description",
  name: "Name",
  code: "Code",
  status: "Status",
  publishedQuestions: "Published questions",
  shortName: "Short name",
  slug: "Address",
  level: "Level",
  terms: "Terms",
  term: "Term",
  streams: "Streams",
  pdf: "PDF",
};

/**
 * Something the agent added (a program, a subject): its name or title was empty before, which no edit can do
 * (both are required), so only the new values show.
 */
function isAddition(row: AdminCatalogEditRow) {
  const { name, title } = row.changes;
  return name?.from === null || title?.from === null;
}

function show(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  return typeof value === "string" ? value : JSON.stringify(value);
}

export default function EditsPage({ searchParams }: PageProps<"/admin/edits">) {
  return (
    <Suspense
      fallback={
        <PageSkeleton crumbs={crumbs} {...head}>
          <ToolbarSkeleton placeholder={search} />
          <TableSkeleton minWidth={900} rows={8} columns={columns} />
        </PageSkeleton>
      }
    >
      <Edits searchParams={searchParams} />
    </Suspense>
  );
}

const targets = {
  resource: { gone: "Deleted paper", href: (row: AdminCatalogEditRow) => `/admin/resources/${row.targetId}` },
  subject: { gone: "Deleted subject", href: (row: AdminCatalogEditRow) => `/admin/subjects/${row.targetId}` },
  program: { gone: "Deleted program", href: (row: AdminCatalogEditRow) => `/admin/programs/${row.targetId}` },
  university: {
    gone: "Deleted university",
    href: (row: AdminCatalogEditRow) => `/admin/universities/${row.targetId}`,
  },
  // A stream is edited on its class's page.
  stream: { gone: "Deleted stream", href: () => null },
} satisfies Record<AdminCatalogEditRow["target"], { gone: string; href: (row: AdminCatalogEditRow) => string | null }>;

function What({ row }: { row: AdminCatalogEditRow }) {
  const target = targets[row.target];
  if (row.targetTitle === null) return <span className="text-ink-soft">{target.gone}</span>;
  const href = target.href(row);
  return (
    <>
      {href ? (
        <Link href={href as Route} className="font-medium text-ink underline decoration-dotted underline-offset-4">
          {row.targetTitle}
        </Link>
      ) : (
        <span className="font-medium text-ink">{row.targetTitle}</span>
      )}
      {row.contextName ? <div className="text-ink-muted text-xs">{row.contextName}</div> : null}
    </>
  );
}

async function Edits({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const params = await searchParams;
  const q = param(params, "q");
  const page = pageParam(params);
  const { rows, total } = await listCatalogEditsForAdmin({ q, page });

  return (
    <AdminPage crumbs={crumbs}>
      <PageTitle {...head} />
      <ListToolbar params={params} total={total} noun={["edit", "edits"]} placeholder={search} />
      {rows.length === 0 ? (
        <ListEmpty
          filtered={Boolean(q)}
          pathname={pathname}
          noun="edits"
          title="No agent edits yet"
          description="When your agent fixes a paper's years, adds a program or its subjects through the MCP server, it shows here."
        />
      ) : (
        <DataTable minWidth={900}>
          <thead>
            <tr>
              <Th>What</Th>
              <Th>Changes</Th>
              <Th>Reason</Th>
              <Th>By</Th>
              <NumTh>When</NumTh>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={row.id}>
                <Td className="max-w-64">
                  <What row={row} />
                </Td>
                <Td className="max-w-96">
                  {isAddition(row) ? <div className="text-ink-muted text-xs">Added</div> : null}
                  {Object.entries(row.changes).map(([field, { from, to }]) => {
                    const label = fieldLabels[field] ?? field;
                    const line = isAddition(row) ? `${label}: ${show(to)}` : `${label}: ${show(from)} → ${show(to)}`;
                    return (
                      <div key={field} title={line} className="line-clamp-2 text-ink">
                        {line}
                      </div>
                    );
                  })}
                </Td>
                <Td className="max-w-72 text-ink-soft">{row.reason}</Td>
                <Td className="whitespace-nowrap text-ink-soft">{row.madeBy}</Td>
                <NumTd className="whitespace-nowrap">{shortDate(row.createdAt)}</NumTd>
              </Tr>
            ))}
          </tbody>
        </DataTable>
      )}
      <Pagination pathname={pathname} params={params} page={page} total={total} />
    </AdminPage>
  );
}
