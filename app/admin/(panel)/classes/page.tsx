import { Plus } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ListEmpty } from "@/components/admin/list";
import { AdminPage, AdminPageSkeleton, PageTitle } from "@/components/admin/page";
import { ButtonLink } from "@/components/ui/button";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Pagination } from "@/components/ui/pagination";
import { DataTable, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { listSchoolClassesForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { pageParam, param, type SearchParams } from "@/lib/list-params";

export const metadata: Metadata = { title: "School classes" };

const pathname = "/admin/classes";

export default function ClassesPage({ searchParams }: PageProps<"/admin/classes">) {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <ClassList searchParams={searchParams} />
    </Suspense>
  );
}

async function ClassList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const params = await searchParams;
  const q = param(params, "q");
  const page = pageParam(params);
  const { rows, total } = await listSchoolClassesForAdmin({ q, page });
  const add = (
    <ButtonLink href="/admin/classes/new">
      <Plus size={14} aria-hidden />
      Add class
    </ButtonLink>
  );

  return (
    <AdminPage crumbs={[{ label: "School classes" }]}>
      <PageTitle
        title="School classes"
        description="School grades (Class 10, Class 12…). Each class has its own subjects, with no semesters."
        actions={add}
      />
      <ListToolbar params={params} total={total} noun={["class", "classes"]} placeholder="Search classes" />
      {rows.length === 0 ? (
        <ListEmpty
          filtered={Boolean(q)}
          pathname={pathname}
          noun="classes"
          title="No school classes yet"
          description="Add a class such as Class 10, then its subjects."
          action={add}
        />
      ) : (
        <DataTable>
          <thead>
            <tr>
              <Th>Class</Th>
              <NumTh>Grade</NumTh>
              <NumTh>Subjects</NumTh>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={row.id}>
                <Td>
                  <Link href={`/admin/classes/${row.id}`} className={rowLinkClasses}>
                    {row.name}
                  </Link>
                </Td>
                <NumTd>{row.grade}</NumTd>
                <NumTd>{row.subjectCount}</NumTd>
              </Tr>
            ))}
          </tbody>
        </DataTable>
      )}
      <Pagination pathname={pathname} params={params} page={page} total={total} />
    </AdminPage>
  );
}
