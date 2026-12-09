import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPage, FormSkeleton, PageTitle } from "@/components/admin/page";
import { uuidParam, type SearchParams } from "@/lib/list-params";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Upload" };

export default function UploadPage({ searchParams }: PageProps<"/admin/resources/new">) {
  return (
    <AdminPage crumbs={[{ label: "Papers and notes", href: "/admin/resources" }, { label: "Upload" }]}>
      <PageTitle
        title="Upload a paper, note or syllabus"
        description="Pick the subject, say what it is, add the PDF or page images. The summary ticks off each part as you go."
      />
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <UploadFormWithSubject searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}

async function UploadFormWithSubject({ searchParams }: { searchParams: Promise<SearchParams> }) {
  // ?subject=<id> preselects the subject (from a subject's Upload button).
  const initial = uuidParam(await searchParams, "subject") ?? undefined;
  return <UploadForm initialSubjectId={initial} />;
}
