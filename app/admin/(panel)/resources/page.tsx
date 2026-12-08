import { Plus } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { DataTable, EmptyState, TableSkeleton, Td, Th, Tr } from "@/components/admin/data-table";
import { AdminPage, PageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/resources/status-badge";
import { ButtonLink } from "@/components/ui/button";
import { resourceContextLabel } from "@/lib/admin/format";
import { listResourcesForAdmin, type ResourceFilters } from "@/lib/admin/resource-queries";
import { requireAdmin } from "@/lib/auth/session";
import { resourceKindLabel } from "@/lib/catalog/resources";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Papers and notes" };

const filters = [
  { label: "All", query: {} },
  { label: "Published", query: { status: "published" } },
  { label: "Drafts", query: { status: "draft" } },
  { label: "Question papers", query: { kind: "question_paper" } },
  { label: "Notes", query: { kind: "note" } },
] as const;

export default function ResourcesPage({ searchParams }: PageProps<"/admin/resources">) {
  return (
    <AdminPage>
      <PageHeader
        title="Papers and notes"
        description="Everything uploaded, newest changes first."
        actions={
          <ButtonLink href="/admin/resources/new" shortcut="U">
            <Plus size={16} aria-hidden />
            Upload
          </ButtonLink>
        }
      />
      <Suspense fallback={<TableSkeleton columns={5} />}>
        <ResourceTable searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}

async function ResourceTable({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const active: ResourceFilters = {
    status: params.status === "published" || params.status === "draft" ? params.status : undefined,
    kind: params.kind === "question_paper" || params.kind === "note" ? params.kind : undefined,
  };
  const rows = await listResourcesForAdmin(active);

  return (
    <div className="grid gap-4">
      <nav aria-label="Filter" className="flex flex-wrap gap-1.5">
        {filters.map((filter) => {
          const query = filter.query as ResourceFilters;
          const current = query.status === active.status && query.kind === active.kind;
          return (
            <Link
              key={filter.label}
              href={{ pathname: "/admin/resources", query }}
              aria-current={current ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center rounded-full border px-3 text-[13px] transition-colors",
                current ? "border-ink bg-ink text-ink-inverse" : "border-line-strong text-ink-soft hover:border-ink/40 hover:text-ink",
              )}
            >
              {filter.label}
            </Link>
          );
        })}
      </nav>

      {rows.length === 0 ? (
        <EmptyState
          title={active.status || active.kind ? "Nothing matches this filter" : "Nothing uploaded yet"}
          description="Upload a question paper or a note and it will appear here."
          action={<ButtonLink href="/admin/resources/new">Upload</ButtonLink>}
        />
      ) : (
        <DataTable>
          <thead>
            <tr>
              <Th>Title</Th>
              <Th>Subject</Th>
              <Th>Type</Th>
              <Th>Status</Th>
              <Th className="text-right">Files</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={row.id}>
                <Td>
                  <Link
                    href={`/admin/resources/${row.id}`}
                    className="font-medium after:absolute after:inset-0 after:content-['']"
                  >
                    {row.title}
                  </Link>
                </Td>
                <Td className="max-w-72 truncate text-ink-soft">{resourceContextLabel(row)}</Td>
                <Td className="text-ink-soft">{resourceKindLabel[row.kind]}</Td>
                <Td>
                  <StatusBadge status={row.status} />
                </Td>
                <Td className="text-right font-mono tabular text-ink-soft">{row.fileCount}</Td>
              </Tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </div>
  );
}
