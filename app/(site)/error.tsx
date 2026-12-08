"use client";

import { ErrorState } from "@/components/error-state";
import { mainCell } from "@/components/site/page";

export default function SiteError(props: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <main className={mainCell}>
      <ErrorState {...props} />
    </main>
  );
}
