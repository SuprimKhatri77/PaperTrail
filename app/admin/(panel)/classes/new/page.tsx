import type { Metadata } from "next";

import { AdminPage, FormSection, PageTitle } from "@/components/admin/page";
import { ClassForm } from "../class-form";

export const metadata: Metadata = { title: "Add class" };

// The form only renders inputs; the action checks the admin session.
export default function NewClassPage() {
  return (
    <AdminPage crumbs={[{ label: "School classes", href: "/admin/classes" }, { label: "New" }]}>
      <PageTitle title="Add a school class" description="Subjects come next, on the class's page." />
      <FormSection title="Details" description="The name, grade and URL students see.">
        <ClassForm />
      </FormSection>
    </AdminPage>
  );
}
