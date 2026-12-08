import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { SetAdminCrumbs } from "@/components/admin/admin-top-bar";
import { AdminPage, PageHeader, PageHeaderSkeleton } from "@/components/admin/page-header";
import { getSchoolClassForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { SubjectForm } from "../../../../subjects/subject-form";

export const metadata: Metadata = { title: "Add subject" };

export default function NewClassSubjectPage({ params }: PageProps<"/admin/classes/[id]/subjects/new">) {
  return (
    <AdminPage>
      <Suspense fallback={<NewSubjectSkeleton />}>
        <NewClassSubject params={params} />
      </Suspense>
    </AdminPage>
  );
}

async function NewClassSubject({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const schoolClass = await getSchoolClassForAdmin(id);
  if (!schoolClass) notFound();

  return (
    <>
      <SetAdminCrumbs
        items={[
          { label: "School classes", href: "/admin/classes" },
          { label: schoolClass.name, href: `/admin/classes/${schoolClass.id}` },
          { label: "New subject" },
        ]}
      />
      <PageHeader title="Add subject" description={`A subject in ${schoolClass.name}.`} />
      <SubjectForm
        parent={{ kind: "class", classId: schoolClass.id, urlPrefix: `/class/${schoolClass.slug}/` }}
      />
    </>
  );
}

function NewSubjectSkeleton() {
  return (
    <div aria-hidden>
      <span className="skeleton mb-4 block h-3.5 w-40" />
      <PageHeaderSkeleton />
      <span className="skeleton block h-40 rounded-lg" />
    </div>
  );
}
