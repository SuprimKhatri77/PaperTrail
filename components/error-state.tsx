"use client";

import { ArrowClockwise } from "@phosphor-icons/react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";

export function ErrorState({
  error,
  retry,
  title = "Something went wrong on our side",
}: {
  error: Error & { digest?: string };
  retry: () => void;
  title?: string;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-24 text-center sm:px-6">
      <h1 className="text-2xl font-medium tracking-[-0.02em]">{title}</h1>
      <p className="mt-3 text-ink-soft">
        Try again in a moment. If it keeps happening, the page may be
        temporarily unavailable.
      </p>
      {error.digest ? (
        <p className="mt-4 font-mono text-xs text-ink-muted">
          Reference {error.digest}
        </p>
      ) : null}
      <Button variant="secondary" className="mt-8" onClick={() => retry()}>
        <ArrowClockwise size={16} aria-hidden />
        Try again
      </Button>
    </div>
  );
}
