"use client";

import { AdminPage } from "@/components/admin/page";
import { ErrorState } from "@/components/error-state";

export default function AdminError(props: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <AdminPage crumbs={[{ label: "Error" }]}>
      <ErrorState {...props} title="This page didn't load" />
    </AdminPage>
  );
}
