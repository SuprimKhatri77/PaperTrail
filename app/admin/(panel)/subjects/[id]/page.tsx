import { Plus } from "@phosphor-icons/react/ssr";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { SetAdminCrumbs } from "@/components/admin/admin-top-bar";
import type { Crumb } from "@/components/ui/breadcrumbs";
import { DataTable, EmptyState, Td, Th, Tr } from "@/components/ui/table";
import { AdminPage, PageHeaderSkeleton } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/resources/status-badge";
import { ButtonLink } from "@/components/ui/button";
import { getSubjectForAdmin } from "@/lib/admin/queries";
import { listResourcesForAdmin } from "@/lib/admin/resource-queries";
import { resourceKindLabel } from "@/lib/catalog/resources";
import { requireAdmin } from "@/lib/auth/session";
import { termLabel } from "@/lib/catalog/terms";
import { SubjectForm, type SubjectParent } from "../subject-form";
import { DeleteSubject } from "./delete-subject";

export const metadata: Metadata = { title: "Subject" };

export default function SubjectPage({ params }: PageProps<"/admin/subjects/[id]">) {
  return (
    <AdminPage>
      <Suspense fallback={<SubjectSkeleton />}>
        <SubjectDetail params={params} />
      </Suspense>
    </AdminPage>
  );
}

async function SubjectDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [subject, items] = await Promise.all([
    getSubjectForAdmin(id),
    listResourcesForAdmin({ subjectId: id }),
  ]);
  if (!subject) notFound();

  const { parent } = subject;
  let crumbs: Crumb[];
  let backHref: string;
  let formParent: SubjectParent;

  if (parent.kind === "program") {
    const { program, university } = parent;
    backHref = `/admin/programs/${program.id}`;
    crumbs = [
      { label: "Universities", href: "/admin/universities" },
      { label: university.name, href: `/admin/universities/${university.id}` },
      { label: program.shortName ?? program.name, href: backHref },
      { label: termLabel(program.termSystem, subject.term ?? 1) },
      { label: subject.name },
    ];
    formParent = {
      kind: "program",
      programId: program.id,
      urlPrefix: `/u/${university.slug}/${program.slug}/`,
      termSystem: program.termSystem,
      termCount: program.termCount,
    };
  } else {
    const { schoolClass } = parent;
    backHref = `/admin/classes/${schoolClass.id}`;
    crumbs = [
      { label: "School classes", href: "/admin/classes" },
      { label: schoolClass.name, href: backHref },
      { label: subject.name },
    ];
    formParent = { kind: "class", classId: schoolClass.id, urlPrefix: `/class/${schoolClass.slug}/` };
  }

  return (
    <>
      <SetAdminCrumbs items={crumbs} />
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-base font-semibold text-ink">{subject.name}</h1>
        <DeleteSubject id={subject.id} name={subject.name} backHref={backHref} />
      </div>

      <div className="grid gap-12">
        <section aria-labelledby="resources-heading">
          <div className="mb-3 flex items-center justify-between gap-4">
            <h2 id="resources-heading" className="text-sm font-semibold">
              Papers and notes
            </h2>
            <ButtonLink href={`/admin/resources/new?subject=${subject.id}` as Route} size="sm">
              <Plus size={14} aria-hidden />
              Upload
            </ButtonLink>
          </div>
          {items.length === 0 ? (
            <EmptyState
              title="Nothing uploaded yet"
              description="Upload past question papers by year, or notes for the whole subject or one unit."
            />
          ) : (
            <DataTable boxed>
              <thead>
                <tr>
                  <Th>Title</Th>
                  <Th>Type</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Files</Th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <Tr key={item.id}>
                    <Td>
                      <Link
                        href={`/admin/resources/${item.id}`}
                        className="font-medium after:absolute after:inset-0 after:content-['']"
                      >
                        {item.title}
                      </Link>
                    </Td>
                    <Td className="text-ink-soft">{resourceKindLabel[item.kind]}</Td>
                    <Td>
                      <StatusBadge status={item.status} />
                    </Td>
                    <Td className="text-right font-mono tabular text-ink-soft">{item.fileCount}</Td>
                  </Tr>
                ))}
              </tbody>
            </DataTable>
          )}
        </section>

        <section aria-labelledby="details-heading">
          <h2 id="details-heading" className="mb-4 text-sm font-semibold">
            Details
          </h2>
          <SubjectForm parent={formParent} subject={subject} />
        </section>
      </div>
    </>
  );
}

function SubjectSkeleton() {
  return (
    <div aria-hidden>
      <span className="skeleton mb-4 block h-3.5 w-40" />
      <PageHeaderSkeleton />
      <span className="skeleton block h-40 rounded-lg" />
    </div>
  );
}
