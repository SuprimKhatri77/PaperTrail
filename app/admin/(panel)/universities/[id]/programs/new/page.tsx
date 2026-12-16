import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { programForm } from "@/components/admin/form-skeletons";
import { AdminPage, PageTitle } from "@/components/admin/page";
import { FormSkeleton, PageSkeleton } from "@/components/admin/skeletons";
import { getUniversityForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { isUuid } from "@/lib/list-params";
import { ProgramForm } from "../../../../programs/program-form";

export const metadata: Metadata = { title: "Add program" };

export default function NewProgramPage({ params }: PageProps<"/admin/universities/[id]/programs/new">) {
  return (
    <Suspense
      fallback={
        <PageSkeleton
          crumbs={[{ label: "Universities", href: "/admin/universities" }, null, { label: "New program" }]}
          title="Add a program"
          description
        >
          <FormSkeleton groups={programForm} filled={false} submit="Add program" aside={["Preview", "After this"]} />
        </PageSkeleton>
      }
    >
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
      <ProgramForm university={{ id: university.id, slug: university.slug, name: university.name }} />
    </AdminPage>
  );
}
