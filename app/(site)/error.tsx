"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/error-state";
import { mainCell } from "@/components/site/page";
import { reportError } from "@/lib/report-error";

export default function SiteError(props: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const { error } = props;
  useEffect(() => {
    reportError(error);
  }, [error]);

  return (
    <main className={mainCell}>
      <ErrorState {...props} />
    </main>
  );
}
