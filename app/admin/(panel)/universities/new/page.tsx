import type { Metadata } from "next";

import { AdminPage, FormSection, PageTitle } from "@/components/admin/page";
import { UniversityForm } from "../university-form";

export const metadata: Metadata = { title: "Add university" };

// The form only renders inputs; the action checks the admin session.
export default function NewUniversityPage() {
  return (
    <AdminPage crumbs={[{ label: "Universities", href: "/admin/universities" }, { label: "New" }]}>
      <PageTitle title="Add a university" description="Programs and subjects come next, on the university's page." />
      <FormSection title="Details" description="The name and URL students see. Short name and location are optional.">
        <UniversityForm />
      </FormSection>
    </AdminPage>
  );
}
