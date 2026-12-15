"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/error-state";
import { reportError } from "@/lib/report-error";

export default function WorkspaceError(props: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const { error } = props;
  useEffect(() => {
    reportError(error);
  }, [error]);

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <ErrorState {...props} />
    </main>
  );
}
