import type { Metadata } from "next";
import { Suspense } from "react";

import { bulkUploadForm } from "@/components/admin/form-skeletons";
import { AdminPage, PageTitle } from "@/components/admin/page";
import { FormSkeleton } from "@/components/admin/skeletons";
import { uuidParam, type SearchParams } from "@/lib/list-params";
import { BulkUploadForm } from "./bulk-upload-form";

export const metadata: Metadata = { title: "Bulk upload" };

export default function BulkUploadPage({ searchParams }: PageProps<"/admin/resources/bulk">) {
  return (
    <AdminPage crumbs={[{ label: "Papers and notes", href: "/admin/resources" }, { label: "Bulk upload" }]}>
      <PageTitle
        title="Upload several PDFs"
        description="One subject, one type, many files: each PDF becomes its own paper, note or syllabus."
      />
      <Suspense
        fallback={
          <FormSkeleton groups={bulkUploadForm} filled={false} saveBar={false} aside={["Summary", "Publish"]} />
        }
      >
        <BulkUploadFormWithSubject searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}

async function BulkUploadFormWithSubject({ searchParams }: { searchParams: Promise<SearchParams> }) {
  // ?subject=<id> preselects the subject (from a subject's page).
  const initial = uuidParam(await searchParams, "subject") ?? undefined;
  return <BulkUploadForm initialSubjectId={initial} />;
}
