"use client";

import { useState } from "react";

import { useObjectUrl } from "@/components/file-tools/parts";

/**
 * Before and after, one over the other, with a handle to slide between them: drag on a phone, arrow keys on a
 * keyboard (the handle is a range input).
 */
export function Compare({ before, after, label }: { before: Blob; after: Blob; label: string }) {
  const [split, setSplit] = useState(50);
  const beforeUrl = useObjectUrl(before);
  const afterUrl = useObjectUrl(after);
  if (!beforeUrl || !afterUrl) return <div className="aspect-[4/3] border border-lp-line bg-paper" />;

  return (
    <figure className="grid gap-2">
      <div className="relative overflow-hidden border border-lp-line bg-paper select-none">
        {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL */}
        <img
          src={afterUrl}
          alt={`${label}, after`}
          className="block max-h-[420px] w-full object-contain"
          draggable={false}
        />
        <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL */}
          <img src={beforeUrl} alt="" className="block max-h-[420px] w-full object-contain" draggable={false} />
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 w-px bg-ink/70"
          style={{ left: `${split}%` }}
        >
          <span className="absolute top-1/2 left-1/2 grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center border border-ink/40 bg-lp-panel font-mono text-[10px] text-ink">
            ⇆
          </span>
        </div>
        <span className="pointer-events-none absolute top-2 left-2 bg-lp-panel/90 px-1.5 py-0.5 font-mono text-[10.5px] text-ink-soft">
          before
        </span>
        <span className="pointer-events-none absolute top-2 right-2 bg-lp-panel/90 px-1.5 py-0.5 font-mono text-[10.5px] text-ink-soft">
          after
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={split}
          onChange={(event) => setSplit(Number(event.target.value))}
          aria-label="Slide between before and after"
          className="absolute inset-0 size-full cursor-ew-resize opacity-0"
        />
      </div>
      <figcaption className="font-mono text-[11px] text-ink-muted">Zoom in on a phone to check small text.</figcaption>
    </figure>
  );
}
