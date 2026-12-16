import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ListEmpty, subjectPlaceLabel } from "@/components/admin/list";
import { AdminPage, PageTitle } from "@/components/admin/page";
import { PageSkeleton, TableSkeleton, ToolbarSkeleton } from "@/components/admin/skeletons";
import { ButtonLink } from "@/components/ui/button";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Pagination } from "@/components/ui/pagination";
import { DataTable, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { getFilterOptionLabel, listSubjectsForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { oneOf, pageParam, param, type SearchParams, uuidParam } from "@/lib/list-params";

export const metadata: Metadata = { title: "Subjects" };

const pathname = "/admin/subjects";
const crumbs = [{ label: "Subjects" }];
const head = {
  title: "Subjects",
  description:
    "Every subject, in a program's semester or year, or in a school class. Add one from its program or class.",
  actions: (
    <ButtonLink href="/admin/resources/new" shortcut="U">
      Upload
    </ButtonLink>
  ),
};
const search = "Search, e.g. bca sem 1 micro";

export default function SubjectsPage({ searchParams }: PageProps<"/admin/subjects">) {
  return (
    <Suspense
      fallback={
        <PageSkeleton crumbs={crumbs} {...head}>
          <ToolbarSkeleton placeholder={search} filters={["Program", "Class", "Uploads"]} />
          <TableSkeleton
            minWidth={680}
            rows={12}
            columns={[
              { label: "Subject" },
              { label: "Where", bar: "w-44" },
              { label: "Papers", num: true },
              { label: "Notes", num: true },
            ]}
          />
        </PageSkeleton>
      }
    >
      <SubjectList searchParams={searchParams} />
    </Suspense>
  );
}

async function SubjectList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const params = await searchParams;
  const q = param(params, "q");
  const programId = uuidParam(params, "program");
  const classId = uuidParam(params, "class");
  const uploads = oneOf(["none"] as const, param(params, "uploads"));
  const page = pageParam(params);
  const [{ rows, total }, programLabel, classLabel] = await Promise.all([
    listSubjectsForAdmin({ q, programId, classId, empty: uploads === "none", page }),
    getFilterOptionLabel("programs", programId),
    getFilterOptionLabel("classes", classId),
  ]);

  return (
    <AdminPage crumbs={crumbs}>
      <PageTitle {...head} />
      <ListToolbar
        params={params}
        total={total}
        noun={["subject", "subjects"]}
        placeholder={search}
        filters={[
          {
            key: "program",
            label: "Program",
            allLabel: "All programs",
            source: "programs",
            selectedLabel: programLabel,
          },
          {
            key: "class",
            label: "Class",
            allLabel: "All classes",
            source: "classes",
            selectedLabel: classLabel,
          },
          {
            key: "uploads",
            label: "Uploads",
            allLabel: "Any",
            options: [{ value: "none", label: "Nothing uploaded" }],
          },
        ]}
      />
      {rows.length === 0 ? (
        <ListEmpty
          filtered={Boolean(q || programId || classId || uploads)}
          pathname={pathname}
          noun="subjects"
          title="No subjects yet"
          description="Subjects live in a program's semester (or year) or in a school class. Open one to add subjects."
          action={<ButtonLink href="/admin/universities">Go to universities</ButtonLink>}
        />
      ) : (
        <DataTable minWidth={680}>
          <thead>
            <tr>
              <Th>Subject</Th>
              <Th>Where</Th>
              <NumTh>Papers</NumTh>
              <NumTh>Notes</NumTh>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={row.id}>
                <Td>
                  <Link href={`/admin/subjects/${row.id}`} className={rowLinkClasses}>
                    {row.name}
                  </Link>
                  {row.code ? <span className="ml-2 font-mono text-[11px] text-ink-muted">{row.code}</span> : null}
                </Td>
                <Td className="text-ink-soft">
                  {subjectPlaceLabel({ ...row, subject: { name: "", term: row.term } })}
                </Td>
                <NumTd>{row.paperCount}</NumTd>
                <NumTd>{row.noteCount}</NumTd>
              </Tr>
            ))}
          </tbody>
        </DataTable>
      )}
      <Pagination pathname={pathname} params={params} page={page} total={total} />
    </AdminPage>
  );
}
