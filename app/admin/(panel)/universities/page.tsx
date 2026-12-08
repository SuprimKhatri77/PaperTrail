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
import { listUniversitiesForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { pageParam, param, type SearchParams } from "@/lib/list-params";

export const metadata: Metadata = { title: "Universities" };

const pathname = "/admin/universities";

export default function UniversitiesPage({ searchParams }: PageProps<"/admin/universities">) {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <UniversityList searchParams={searchParams} />
    </Suspense>
  );
}

async function UniversityList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const params = await searchParams;
  const q = param(params, "q");
  const page = pageParam(params);
  const { rows, total } = await listUniversitiesForAdmin({ q, page });
  const add = (
    <ButtonLink href="/admin/universities/new">
      <Plus size={14} aria-hidden />
      Add university
    </ButtonLink>
  );

  return (
    <AdminPage crumbs={[{ label: "Universities" }]}>
      <PageTitle
        title="Universities"
        description="Each university offers programs (BCA, BBA…), and each program has subjects by semester or year."
        actions={add}
      />
      <ListToolbar params={params} total={total} noun={["university", "universities"]} placeholder="Search by name" />
      {rows.length === 0 ? (
        <ListEmpty
          filtered={Boolean(q)}
          pathname={pathname}
          noun="universities"
          title="No universities yet"
          description="Add a university, then its programs and subjects, to start uploading papers."
          action={add}
        />
      ) : (
        <DataTable>
          <thead>
            <tr>
              <Th>University</Th>
              <Th>Location</Th>
              <NumTh>Programs</NumTh>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={row.id}>
                <Td>
                  <Link href={`/admin/universities/${row.id}`} className={rowLinkClasses}>
                    {row.name}
                  </Link>
                  {row.shortName ? <span className="ml-2 font-mono text-[11px] text-ink-muted">{row.shortName}</span> : null}
                </Td>
                <Td className="text-ink-soft">{row.location ?? "—"}</Td>
                <NumTd>{row.programCount}</NumTd>
              </Tr>
            ))}
          </tbody>
        </DataTable>
      )}
      <Pagination pathname={pathname} params={params} page={page} total={total} />
    </AdminPage>
  );
}
