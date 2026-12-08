import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AdminPage, AdminPageSkeleton, FormSection, FormSkeleton, PageTitle } from "@/components/admin/page";
import { getUniversityForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { isUuid } from "@/lib/list-params";
import { ProgramForm } from "../../../../programs/program-form";

export const metadata: Metadata = { title: "Add program" };

export default function NewProgramPage({ params }: PageProps<"/admin/universities/[id]/programs/new">) {
  return (
    <Suspense fallback={<AdminPageSkeleton><FormSkeleton fields={5} /></AdminPageSkeleton>}>
      <NewProgram params={params} />
    </Suspense>
  );
}

async function NewProgram({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const university = await getUniversityForAdmin(id);
  if (!university) notFound();

  return (
    <AdminPage
      crumbs={[
        { label: "Universities", href: "/admin/universities" },
        { label: university.name, href: `/admin/universities/${university.id}` },
        { label: "New program" },
      ]}
    >
      <PageTitle title="Add a program" description={`A program offered by ${university.name}. Subjects come next.`} />
      <FormSection
        title="Details"
        description="Semester-wise programs hold exams every six months; yearly programs once a year. Subjects are grouped by these terms."
      >
        <ProgramForm university={{ id: university.id, slug: university.slug }} />
      </FormSection>
    </AdminPage>
  );
}
