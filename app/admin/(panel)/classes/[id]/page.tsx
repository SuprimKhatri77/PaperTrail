import type { Route } from "next";
import { Plus } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Breadcrumbs } from "@/components/admin/breadcrumbs";
import { DataTable, EmptyState, Td, Th, Tr } from "@/components/admin/data-table";
import { AdminPage, PageHeaderSkeleton } from "@/components/admin/page-header";
import { ButtonLink } from "@/components/ui/button";
import { getSchoolClassForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { ClassForm } from "../class-form";
import { DeleteClass } from "./delete-class";

export const metadata: Metadata = { title: "School class" };

export default function ClassPage({ params }: PageProps<"/admin/classes/[id]">) {
  return (
    <AdminPage>
      <Suspense fallback={<ClassSkeleton />}>
        <ClassDetail params={params} />
      </Suspense>
    </AdminPage>
  );
}

async function ClassDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const schoolClass = await getSchoolClassForAdmin(id);
  if (!schoolClass) notFound();

  return (
    <>
      <Breadcrumbs items={[{ label: "School classes", href: "/admin/classes" }, { label: schoolClass.name }]} />
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-medium tracking-[-0.02em]">{schoolClass.name}</h1>
        <DeleteClass id={schoolClass.id} name={schoolClass.name} />
      </div>

      <section aria-labelledby="subjects-heading" className="mb-12">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 id="subjects-heading" className="text-[15px] font-medium">
            Subjects
          </h2>
          <ButtonLink href={`/admin/classes/${schoolClass.id}/subjects/new` as Route} variant="secondary" size="sm">
            <Plus size={14} aria-hidden />
            Add subject
          </ButtonLink>
        </div>
        {schoolClass.subjects.length === 0 ? (
          <EmptyState title="No subjects yet" description="Add a subject such as Science, then upload its papers." />
        ) : (
          <DataTable>
            <thead>
              <tr>
                <Th>Subject</Th>
                <Th>Code</Th>
                <Th className="text-right">Resources</Th>
              </tr>
            </thead>
            <tbody>
              {schoolClass.subjects.map((subject) => (
                <Tr key={subject.id}>
                  <Td>
                    <Link
                      href={`/admin/subjects/${subject.id}`}
                      className="font-medium after:absolute after:inset-0 after:content-['']"
                    >
                      {subject.name}
                    </Link>
                  </Td>
                  <Td className="font-mono text-xs text-ink-muted">{subject.code ?? "—"}</Td>
                  <Td className="text-right font-mono tabular text-ink-soft">{subject.resourceCount}</Td>
                </Tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </section>

      <section aria-labelledby="details-heading">
        <h2 id="details-heading" className="mb-4 text-[15px] font-medium">
          Details
        </h2>
        <ClassForm schoolClass={schoolClass} />
      </section>
    </>
  );
}

function ClassSkeleton() {
  return (
    <div aria-hidden>
      <span className="skeleton mb-4 block h-3.5 w-40" />
      <PageHeaderSkeleton />
      <span className="skeleton block h-40 rounded-lg" />
    </div>
  );
}
