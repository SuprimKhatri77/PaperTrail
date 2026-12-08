import type { Metadata } from "next";

import { Breadcrumbs } from "@/components/admin/breadcrumbs";
import { AdminPage, PageHeader } from "@/components/admin/page-header";
import { UniversityForm } from "../university-form";

export const metadata: Metadata = { title: "Add university" };

// The form only renders inputs; the action checks the admin session.
export default function NewUniversityPage() {
  return (
    <AdminPage>
      <Breadcrumbs items={[{ label: "Universities", href: "/admin/universities" }, { label: "New" }]} />
      <PageHeader title="Add university" description="Programs and subjects come next, on the university page." />
      <UniversityForm />
    </AdminPage>
  );
}
