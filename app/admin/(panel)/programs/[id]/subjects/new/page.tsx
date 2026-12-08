import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { SetAdminCrumbs } from "@/components/admin/admin-top-bar";
import { AdminPage, PageHeader, PageHeaderSkeleton } from "@/components/admin/page-header";
import { getProgramForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { SubjectForm } from "../../../../subjects/subject-form";

export const metadata: Metadata = { title: "Add subject" };

export default function NewProgramSubjectPage({
  params,
  searchParams,
}: PageProps<"/admin/programs/[id]/subjects/new">) {
  return (
    <AdminPage>
      <Suspense fallback={<NewSubjectSkeleton />}>
        <NewProgramSubject params={params} searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}

async function NewProgramSubject({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const program = await getProgramForAdmin(id);
  if (!program) notFound();

  const requested = Number(Array.isArray(query.term) ? query.term[0] : query.term);
  const defaultTerm = Number.isInteger(requested) && requested >= 1 && requested <= program.termCount ? requested : 1;
  const { university } = program;

  return (
    <>
      <SetAdminCrumbs
        items={[
          { label: "Universities", href: "/admin/universities" },
          { label: university.name, href: `/admin/universities/${university.id}` },
          { label: program.shortName ?? program.name, href: `/admin/programs/${program.id}` },
          { label: "New subject" },
        ]}
      />
      <PageHeader title="Add subject" description={`A subject in ${program.name}.`} />
      <SubjectForm
        parent={{
          kind: "program",
          programId: program.id,
          urlPrefix: `/u/${university.slug}/${program.slug}/`,
          termSystem: program.termSystem,
          termCount: program.termCount,
          defaultTerm,
        }}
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
