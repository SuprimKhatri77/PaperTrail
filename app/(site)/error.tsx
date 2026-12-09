"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { ErrorState } from "@/components/error-state";
import { mainCell } from "@/components/site/page";

export default function SiteError(props: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const { error } = props;
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <main className={mainCell}>
      <ErrorState {...props} />
    </main>
  );
}
