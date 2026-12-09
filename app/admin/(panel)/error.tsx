"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { AdminPage } from "@/components/admin/page";
import { ErrorState } from "@/components/error-state";

export default function AdminError(props: { error: Error & { digest?: string }; retry: () => void }) {
  const { error } = props;
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <AdminPage crumbs={[{ label: "Error" }]}>
      <ErrorState {...props} title="This page didn't load" />
    </AdminPage>
  );
}
