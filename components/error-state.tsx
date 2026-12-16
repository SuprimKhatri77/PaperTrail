"use client";

import { ArrowClockwise } from "@phosphor-icons/react";
import { useEffect } from "react";

import { Corners } from "@/components/landing/frame";
import { Button } from "@/components/ui/button";

/** A page that failed to render: a framed note on the hatch with a retry button and the error reference. */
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
    <div className="lp-hatch flex flex-1 items-start justify-center px-4 py-16 sm:py-24">
      <div
        role="alert"
        className="relative w-full max-w-md border border-line bg-surface px-6 py-7 text-center sm:px-8"
      >
        <Corners />
        <p className="font-mono text-[11px] text-ink-muted">error</p>
        <h1 className="mt-2 text-lg font-medium tracking-[-0.01em] text-ink">{title}</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
          Try again in a moment. If it keeps happening, the page may be temporarily unavailable.
        </p>
        {error.digest ? <p className="mt-4 font-mono text-[11px] text-ink-muted">ref {error.digest}</p> : null}
        <Button variant="secondary" className="mt-6" onClick={() => retry()}>
          <ArrowClockwise size={14} aria-hidden />
          Try again
        </Button>
      </div>
    </div>
  );
}
