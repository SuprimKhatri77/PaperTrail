import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ListEmpty } from "@/components/admin/list";
import { AdminPage, AdminPageSkeleton, PageTitle } from "@/components/admin/page";
import { ButtonLink } from "@/components/ui/button";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Pagination } from "@/components/ui/pagination";
import { DataTable, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { getFilterOptionLabel, listProgramsForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { programLevelLabel, termSystemLabel } from "@/lib/catalog/terms";
import { oneOf, pageParam, param, type SearchParams, uuidParam } from "@/lib/list-params";
import { programLevel } from "@/lib/db/schema";

export const metadata: Metadata = { title: "Programs" };

const pathname = "/admin/programs";

export default function ProgramsPage({ searchParams }: PageProps<"/admin/programs">) {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <ProgramList searchParams={searchParams} />
    </Suspense>
  );
}

async function ProgramList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const params = await searchParams;
  const q = param(params, "q");
  const universityId = uuidParam(params, "university");
  const level = oneOf(programLevel.enumValues, param(params, "level"));
  const page = pageParam(params);
  const [{ rows, total }, universityLabel] = await Promise.all([
    listProgramsForAdmin({ q, universityId, level, page }),
    getFilterOptionLabel("universities", universityId),
  ]);

  return (
    <AdminPage crumbs={[{ label: "Programs" }]}>
      <PageTitle
        title="Programs"
        description="Every program across universities. Add one from its university's page."
        actions={
          <ButtonLink href="/admin/universities" variant="secondary">
            Go to universities
          </ButtonLink>
        }
      />
      <ListToolbar
        params={params}
        total={total}
        noun={["program", "programs"]}
        placeholder="Search programs or universities"
        filters={[
          {
            key: "university",
            label: "University",
            allLabel: "All universities",
            source: "universities",
            selectedLabel: universityLabel,
          },
          {
            key: "level",
            label: "Level",
            allLabel: "All levels",
            options: programLevel.enumValues.map((value) => ({ value, label: programLevelLabel[value] })),
          },
        ]}
      />
      {rows.length === 0 ? (
        <ListEmpty
          filtered={Boolean(q || universityId || level)}
          pathname={pathname}
          noun="programs"
          title="No programs yet"
          description="Open a university and add its programs, such as BCA or BBA."
          action={<ButtonLink href="/admin/universities">Go to universities</ButtonLink>}
        />
      ) : (
        <DataTable minWidth={680}>
          <thead>
            <tr>
              <Th>Program</Th>
              <Th>University</Th>
              <Th>Level</Th>
              <Th>Exams</Th>
              <NumTh>Subjects</NumTh>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={row.id}>
                <Td>
                  <Link href={`/admin/programs/${row.id}`} className={rowLinkClasses}>
                    {row.shortName ?? row.name}
                  </Link>
                  {row.shortName ? <span className="ml-2 text-ink-muted">{row.name}</span> : null}
                </Td>
                <Td className="text-ink-soft">{row.university.shortName ?? row.university.name}</Td>
                <Td className="text-ink-soft">{programLevelLabel[row.level]}</Td>
                <Td className="text-ink-soft">
                  {termSystemLabel(row.termSystem)} · {row.termCount}
                </Td>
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
