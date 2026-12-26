"use client";

import { ArrowClockwise } from "@phosphor-icons/react";
import { useEffect } from "react";

import { Corners } from "@/components/landing/frame";
import { ReportProblem } from "@/components/site/report-problem";
import { Button } from "@/components/ui/button";

/**
 * A page that failed to render: a framed note on the hatch with a retry button and the error reference. The
 * default title is for the public pages ("it happens sometimes, go on, try again"); admin passes a plain one.
 */
export function ErrorState({
  error,
  retry,
  title = "Kaile kai ta vaihalcha ne, la feri try gara!",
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
          Something broke on our side, not yours. If it keeps happening, the page may be down for a bit.
        </p>
        {error.digest ? <p className="mt-4 font-mono text-[11px] text-ink-muted">ref {error.digest}</p> : null}
        <Button variant="secondary" className="mt-6" onClick={() => retry()}>
          <ArrowClockwise size={14} aria-hidden />
          Try again
        </Button>
        <p className="mt-4 text-[13px] text-ink-muted">
          Still broken?{" "}
          <ReportProblem className="text-ink-soft underline decoration-ink/25 underline-offset-4 hover:text-ink">
            Tell us what happened
          </ReportProblem>
        </p>
      </div>
    </div>
  );
}
