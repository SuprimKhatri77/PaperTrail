import { Plus } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { DataTable, EmptyState, TableSkeleton, Td, Th, Tr } from "@/components/admin/data-table";
import { AdminPage, PageHeader } from "@/components/admin/page-header";
import { ButtonLink } from "@/components/ui/button";
import { listUniversitiesForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Universities" };

export default function UniversitiesPage() {
  return (
    <AdminPage>
      <PageHeader
        title="Universities"
        description="Universities and the programs they offer."
        actions={
          <ButtonLink href="/admin/universities/new">
            <Plus size={16} aria-hidden />
            Add university
          </ButtonLink>
        }
      />
      <Suspense fallback={<TableSkeleton columns={3} />}>
        <UniversityTable />
      </Suspense>
    </AdminPage>
  );
}

async function UniversityTable() {
  await requireAdmin();
  const rows = await listUniversitiesForAdmin();

  if (rows.length === 0) {
    return (
      <EmptyState
        title="No universities yet"
        description="Add a university, then its programs and subjects, to start uploading papers."
        action={<ButtonLink href="/admin/universities/new">Add university</ButtonLink>}
      />
    );
  }

  return (
    <DataTable>
      <thead>
        <tr>
          <Th>Name</Th>
          <Th>Location</Th>
          <Th className="text-right">Programs</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <Tr key={row.id}>
            <Td>
              <Link
                href={`/admin/universities/${row.id}`}
                className="font-medium after:absolute after:inset-0 after:content-['']"
              >
                {row.name}
              </Link>
              {row.shortName ? <span className="ml-2 font-mono text-xs text-ink-muted">{row.shortName}</span> : null}
            </Td>
            <Td className="text-ink-soft">{row.location ?? "—"}</Td>
            <Td className="text-right font-mono tabular text-ink-soft">{row.programCount}</Td>
          </Tr>
        ))}
      </tbody>
    </DataTable>
  );
}
