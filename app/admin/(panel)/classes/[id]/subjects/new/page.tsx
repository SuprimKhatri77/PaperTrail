import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { subjectForm } from "@/components/admin/form-skeletons";
import { AdminPage, PageTitle } from "@/components/admin/page";
import { FormSkeleton, PageSkeleton } from "@/components/admin/skeletons";
import { getSchoolClassForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { isUuid } from "@/lib/list-params";
import { SubjectForm } from "../../../../subjects/subject-form";

export const metadata: Metadata = { title: "Add subject" };

export default function NewClassSubjectPage({ params }: PageProps<"/admin/classes/[id]/subjects/new">) {
  return (
    <Suspense
      fallback={
        <PageSkeleton
          crumbs={[{ label: "School classes", href: "/admin/classes" }, null, { label: "New subject" }]}
          title="Add a subject"
          description
        >
          <FormSkeleton
            groups={subjectForm(false)}
            filled={false}
            submit="Add subject"
            aside={["Preview", "After this"]}
          />
        </PageSkeleton>
      }
    >
      <NewClassSubject params={params} />
    </Suspense>
  );
}

async function NewClassSubject({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const schoolClass = await getSchoolClassForAdmin(id);
  if (!schoolClass) notFound();

  return (
    <AdminPage
      crumbs={[
        { label: "School classes", href: "/admin/classes" },
        { label: schoolClass.name, href: `/admin/classes/${schoolClass.id}` },
        { label: "New subject" },
      ]}
    >
      <PageTitle title="Add a subject" description={`A subject in ${schoolClass.name}. Papers and notes come next.`} />
      <SubjectForm
        parent={{
          kind: "class",
          classId: schoolClass.id,
          urlPrefix: `/class/${schoolClass.slug}/`,
          place: [schoolClass.name],
          streams: schoolClass.streams,
        }}
      />
    </AdminPage>
  );
}
