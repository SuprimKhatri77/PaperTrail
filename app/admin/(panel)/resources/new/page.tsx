import type { Metadata } from "next";
import { Suspense } from "react";

import { uploadForm } from "@/components/admin/form-skeletons";
import { AdminPage, PageTitle } from "@/components/admin/page";
import { FormSkeleton } from "@/components/admin/skeletons";
import { ButtonLink } from "@/components/ui/button";
import { param, uuidParam, type SearchParams } from "@/lib/list-params";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Upload" };

export default function UploadPage({ searchParams }: PageProps<"/admin/resources/new">) {
  return (
    <AdminPage crumbs={[{ label: "Papers and notes", href: "/admin/resources" }, { label: "Upload" }]}>
      <PageTitle
        title="Upload a paper, note or syllabus"
        description="Pick the subject, say what it is, add the PDF or page images. The summary ticks off each part as you go."
        actions={
          <ButtonLink href="/admin/resources/bulk" variant="secondary">
            Upload several PDFs
          </ButtonLink>
        }
      />
      <Suspense
        fallback={<FormSkeleton groups={uploadForm} filled={false} saveBar={false} aside={["Summary", "Publish"]} />}
      >
        <UploadFormWithSubject searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}

async function UploadFormWithSubject({ searchParams }: { searchParams: Promise<SearchParams> }) {
  // ?subject=<id> preselects the subject (from a subject's Upload button);
  // ?year= the exam year (from a request for a missing paper).
  const params = await searchParams;
  const initial = uuidParam(params, "subject") ?? undefined;
  const year = Number(param(params, "year"));
  const initialYear = Number.isInteger(year) && year >= 1950 && year <= 2200 ? year : undefined;
  return <UploadForm initialSubjectId={initial} initialYear={initialYear} />;
}
