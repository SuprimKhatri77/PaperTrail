"use client";

import { useEffect } from "react";
import { AdminPage } from "@/components/admin/page";
import { ErrorState } from "@/components/error-state";
import { reportError } from "@/lib/report-error";

export default function AdminError(props: { error: Error & { digest?: string }; retry: () => void }) {
  const { error } = props;
  useEffect(() => {
    reportError(error);
  }, [error]);

  return (
    <AdminPage crumbs={[{ label: "Error" }]}>
      <ErrorState {...props} title="This page didn't load" />
    </AdminPage>
  );
}
