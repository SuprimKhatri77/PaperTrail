import type { Metadata } from "next";

import { SetAdminCrumbs } from "@/components/admin/admin-top-bar";
import { AdminPage, PageHeader } from "@/components/admin/page-header";
import { UniversityForm } from "../university-form";

export const metadata: Metadata = { title: "Add university" };

// The form only renders inputs; the action checks the admin session.
export default function NewUniversityPage() {
  return (
    <AdminPage>
      <SetAdminCrumbs items={[{ label: "Universities", href: "/admin/universities" }, { label: "New" }]} />
      <PageHeader title="Add university" description="Programs and subjects come next, on the university page." />
      <UniversityForm />
    </AdminPage>
  );
}
