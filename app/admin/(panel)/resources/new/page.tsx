import type { Metadata } from "next";
import { Suspense } from "react";

import { SetAdminCrumbs } from "@/components/admin/admin-top-bar";
import { AdminPage, PageHeader } from "@/components/admin/page-header";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Upload" };

export default function UploadPage({ searchParams }: PageProps<"/admin/resources/new">) {
  return (
    <AdminPage>
      <SetAdminCrumbs items={[{ label: "Papers and notes", href: "/admin/resources" }, { label: "Upload" }]} />
      <PageHeader title="Upload a paper or note" description="Pick the subject, describe the file, then add the PDF or page images." />
      <Suspense>
        <UploadFormWithSubject searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}

async function UploadFormWithSubject({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { subject } = await searchParams;
  const initial = typeof subject === "string" && /^[0-9a-f-]{36}$/i.test(subject) ? subject : undefined;
  return <UploadForm initialSubjectId={initial} />;
}
