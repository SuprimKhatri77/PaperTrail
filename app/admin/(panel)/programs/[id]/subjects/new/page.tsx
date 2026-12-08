import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AdminPage, AdminPageSkeleton, FormSection, FormSkeleton, PageTitle } from "@/components/admin/page";
import { getProgramForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { isUuid, param, type SearchParams } from "@/lib/list-params";
import { SubjectForm } from "../../../../subjects/subject-form";

export const metadata: Metadata = { title: "Add subject" };

export default function NewProgramSubjectPage({ params, searchParams }: PageProps<"/admin/programs/[id]/subjects/new">) {
  return (
    <Suspense fallback={<AdminPageSkeleton><FormSkeleton /></AdminPageSkeleton>}>
      <NewProgramSubject params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function NewProgramSubject({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  const program = await getProgramForAdmin(id);
  if (!program) notFound();

  const requested = Number(param(query, "term"));
  const defaultTerm = Number.isInteger(requested) && requested >= 1 && requested <= program.termCount ? requested : 1;
  const { university } = program;

  return (
    <AdminPage
      crumbs={[
        { label: "Programs", href: "/admin/programs" },
        { label: program.shortName ?? program.name, href: `/admin/programs/${program.id}` },
        { label: "New subject" },
      ]}
    >
      <PageTitle
        title="Add a subject"
        description={`A subject in ${program.name} at ${university.name}. Papers and notes come next.`}
      />
      <FormSection
        title="Details"
        description="The name, an optional course code as printed on the exam papers, and the semester or year it's taught in."
      >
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
      </FormSection>
    </AdminPage>
  );
}
