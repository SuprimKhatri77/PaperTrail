import { Plus } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { DataTable, EmptyState, TableSkeleton, Td, Th, Tr } from "@/components/admin/data-table";
import { AdminPage, PageHeader } from "@/components/admin/page-header";
import { ButtonLink } from "@/components/ui/button";
import { listSchoolClassesForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = { title: "School classes" };

export default function ClassesPage() {
  return (
    <AdminPage>
      <PageHeader
        title="School classes"
        description="Grades 1 to 12 and their subjects."
        actions={
          <ButtonLink href="/admin/classes/new">
            <Plus size={16} aria-hidden />
            Add class
          </ButtonLink>
        }
      />
      <Suspense fallback={<TableSkeleton columns={3} />}>
        <ClassTable />
      </Suspense>
    </AdminPage>
  );
}

async function ClassTable() {
  await requireAdmin();
  const rows = await listSchoolClassesForAdmin();

  if (rows.length === 0) {
    return (
      <EmptyState
        title="No classes yet"
        description="Add a class, then its subjects, to start uploading school papers."
        action={<ButtonLink href="/admin/classes/new">Add class</ButtonLink>}
      />
    );
  }

  return (
    <DataTable>
      <thead>
        <tr>
          <Th>Name</Th>
          <Th>Grade</Th>
          <Th className="text-right">Subjects</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <Tr key={row.id}>
            <Td>
              <Link
                href={`/admin/classes/${row.id}`}
                className="font-medium after:absolute after:inset-0 after:content-['']"
              >
                {row.name}
              </Link>
            </Td>
            <Td className="font-mono tabular text-ink-soft">{row.grade}</Td>
            <Td className="text-right font-mono tabular text-ink-soft">{row.subjectCount}</Td>
          </Tr>
        ))}
      </tbody>
    </DataTable>
  );
}
