import { Plus } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ListEmpty } from "@/components/admin/list";
import { AdminPage, PageTitle } from "@/components/admin/page";
import { PageSkeleton, TableSkeleton, ToolbarSkeleton } from "@/components/admin/skeletons";
import { ButtonLink } from "@/components/ui/button";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Pagination } from "@/components/ui/pagination";
import { DataTable, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { listSchoolClassesForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { pageParam, param, type SearchParams } from "@/lib/list-params";

export const metadata: Metadata = { title: "School classes" };

const pathname = "/admin/classes";
const crumbs = [{ label: "School classes" }];
const head = {
  title: "School classes",
  description: "School grades (Class 10, Class 12…). Each class has its own subjects, with no semesters.",
  actions: (
    <ButtonLink href="/admin/classes/new">
      <Plus size={14} aria-hidden />
      Add class
    </ButtonLink>
  ),
};
const search = "Search classes";

export default function ClassesPage({ searchParams }: PageProps<"/admin/classes">) {
  return (
    <Suspense
      fallback={
        <PageSkeleton crumbs={crumbs} {...head}>
          <ToolbarSkeleton placeholder={search} />
          <TableSkeleton
            columns={[{ label: "Class" }, { label: "Grade", num: true }, { label: "Subjects", num: true }]}
            rows={6}
          />
        </PageSkeleton>
      }
    >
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

  return (
    <AdminPage crumbs={crumbs}>
      <PageTitle {...head} />
      <ListToolbar params={params} total={total} noun={["class", "classes"]} placeholder={search} />
      {rows.length === 0 ? (
        <ListEmpty
          filtered={Boolean(q)}
          pathname={pathname}
          noun="classes"
          title="No school classes yet"
          description="Add a class such as Class 10, then its subjects."
          action={head.actions}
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
