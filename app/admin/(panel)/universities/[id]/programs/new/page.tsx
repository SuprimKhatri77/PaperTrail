import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { SetAdminCrumbs } from "@/components/admin/admin-top-bar";
import { AdminPage, PageHeader, PageHeaderSkeleton } from "@/components/admin/page-header";
import { getUniversityForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { ProgramForm } from "../../../../programs/program-form";

export const metadata: Metadata = { title: "Add program" };

export default function NewProgramPage({ params }: PageProps<"/admin/universities/[id]/programs/new">) {
  return (
    <AdminPage>
      <Suspense fallback={<NewProgramSkeleton />}>
        <NewProgram params={params} />
      </Suspense>
    </AdminPage>
  );
}

async function NewProgram({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const university = await getUniversityForAdmin(id);
  if (!university) notFound();

  return (
    <>
      <SetAdminCrumbs
        items={[
          { label: "Universities", href: "/admin/universities" },
          { label: university.name, href: `/admin/universities/${university.id}` },
          { label: "New program" },
        ]}
      />
      <PageHeader title="Add program" description={`A program offered by ${university.name}.`} />
      <ProgramForm university={{ id: university.id, slug: university.slug }} />
    </>
  );
}

function NewProgramSkeleton() {
  return (
    <div aria-hidden>
      <span className="skeleton mb-4 block h-3.5 w-40" />
      <PageHeaderSkeleton />
      <span className="skeleton block h-40 rounded-lg" />
    </div>
  );
}
