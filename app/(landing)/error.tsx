"use client";

import { ErrorState } from "@/components/error-state";

export default function LandingError(props: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col">
      <ErrorState {...props} />
    </main>
  );
}
