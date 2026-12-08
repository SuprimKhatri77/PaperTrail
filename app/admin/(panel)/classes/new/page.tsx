import type { Metadata } from "next";

import { SetAdminCrumbs } from "@/components/admin/admin-top-bar";
import { AdminPage, PageHeader } from "@/components/admin/page-header";
import { ClassForm } from "../class-form";

export const metadata: Metadata = { title: "Add class" };

// The form only renders inputs; the action checks the admin session.
export default function NewClassPage() {
  return (
    <AdminPage>
      <SetAdminCrumbs items={[{ label: "School classes", href: "/admin/classes" }, { label: "New" }]} />
      <PageHeader title="Add class" description="Subjects come next, on the class page." />
      <ClassForm />
    </AdminPage>
  );
}
