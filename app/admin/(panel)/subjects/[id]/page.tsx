import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Breadcrumbs, type Crumb } from "@/components/admin/breadcrumbs";
import { AdminPage, PageHeaderSkeleton } from "@/components/admin/page-header";
import { getSubjectForAdmin } from "@/lib/admin/queries";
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
  const subject = await getSubjectForAdmin(id);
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
      <Breadcrumbs items={crumbs} />
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-medium tracking-[-0.02em]">{subject.name}</h1>
        <DeleteSubject id={subject.id} name={subject.name} backHref={backHref} />
      </div>

      <div className="grid gap-12">
        <section aria-labelledby="details-heading">
          <h2 id="details-heading" className="mb-4 text-[15px] font-medium">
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
