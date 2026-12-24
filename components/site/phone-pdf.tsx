"use client";

import { ArrowSquareOut, FilePdf } from "@phosphor-icons/react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { buttonClasses } from "@/components/ui/button";
import { formatFileSize } from "@/lib/catalog/resources";
import { cn } from "@/lib/utils";

/*
 * A PDF on a phone. Most mobile browsers can't show a PDF inside a page (Android Chrome shows nothing, iPhone Safari
 * the first page only), so below `sm` the pages are drawn here with pdf.js, one under the other at the screen's
 * width; pinch to zoom is the browser's own. pdf.js (about 1 MB) and the file load only on a phone, and only once
 * the paper comes near the screen; each page is drawn only as it comes near too. Until then, and if drawing fails,
 * this is the card with an Open PDF button, which is also what the server renders.
 */

const narrowQuery = "(max-width: 639.98px)";

function subscribe(onChange: () => void) {
  const list = window.matchMedia(narrowQuery);
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
}

type PageSize = { width: number; height: number };
type Loaded = { doc: PDFDocumentProxy; sizes: PageSize[] };

/** Starts loading this far before the paper scrolls into view. */
const AHEAD = "600px 0px";
/** Sharper than the screen's pixels makes pinch-zoomed text readable; more costs memory on long scans. */
const MAX_PIXEL_RATIO = 2;

async function loadPdf(href: string): Promise<Loaded> {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerPort) {
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), {
      type: "module",
    });
  }
  // The whole file with fetch, not pdf.js's range requests: it goes through the service worker, which keeps it
  // for offline like any opened paper.
  const response = await fetch(href);
  if (!response.ok) throw new Error(`PDF fetch failed: ${response.status}`);
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await response.arrayBuffer()) }).promise;
  if (doc.numPages === 0) throw new Error("PDF has no pages");
  const sizes: PageSize[] = [];
  for (let number = 1; number <= doc.numPages; number++) {
    const { width, height } = (await doc.getPage(number)).getViewport({ scale: 1 });
    sizes.push({ width, height });
  }
  return { doc, sizes };
}

export function PhonePdf({
  href,
  name,
  sizeBytes,
  title,
}: {
  href: string;
  name: string;
  sizeBytes: number | null;
  title: string;
}) {
  const narrow = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(narrowQuery).matches,
    () => false,
  );
  const cardRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);

  // Near the screen, on a phone: start loading.
  useEffect(() => {
    const card = cardRef.current;
    if (!narrow || near || !card) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: AHEAD },
    );
    observer.observe(card);
    return () => observer.disconnect();
  }, [narrow, near]);

  useEffect(() => {
    if (!near) return;
    let cancelled = false;
    let doc: PDFDocumentProxy | null = null;
    loadPdf(href).then(
      (result) => {
        doc = result.doc;
        if (cancelled) void doc.loadingTask.destroy();
        else setLoaded(result);
      },
      (error: unknown) => {
        console.error("[phone-pdf] Couldn't draw the PDF", error);
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
      void doc?.loadingTask.destroy();
    };
  }, [href, near]);

  if (narrow && loaded && !failed) {
    return (
      <ol aria-label={`${title}, ${loaded.sizes.length} pages`} className="space-y-4 sm:hidden">
        {loaded.sizes.map((size, index) => (
          <PdfPage
            key={index}
            doc={loaded.doc}
            number={index + 1}
            count={loaded.sizes.length}
            size={size}
            title={title}
            onFail={fail}
          />
        ))}
      </ol>
    );
  }

  return (
    <div ref={cardRef} className="rounded-md border border-line bg-surface-raised p-4 max-sm:m-4 sm:hidden">
      <div className="flex items-start gap-3">
        <FilePdf size={24} aria-hidden className="shrink-0 text-ink-muted" />
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium">{name}</p>
          <p className="tabular mt-0.5 font-mono text-xs text-ink-muted">
            {near && !failed ? "Loading pages…" : sizeBytes ? formatFileSize(sizeBytes) : null}
          </p>
        </div>
      </div>
      <a
        href={href}
        target="_blank"
        rel="noopener"
        className={buttonClasses({ variant: "secondary", size: "sm", className: "mt-3 w-full" })}
      >
        <ArrowSquareOut size={16} aria-hidden />
        Open PDF
      </a>
    </div>
  );
}

function PdfPage({
  doc,
  number,
  count,
  size,
  title,
  onFail,
}: {
  doc: PDFDocumentProxy;
  number: number;
  count: number;
  size: PageSize;
  title: string;
  onFail: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas || drawn) return;
    let task: { cancel(): void; promise: Promise<void> } | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting) || task) return;
        observer.disconnect();
        void doc.getPage(number).then((page) => {
          const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
          const viewport = page.getViewport({ scale: (box.clientWidth / size.width) * ratio });
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          task = page.render({ canvas, viewport });
          return task.promise.then(
            () => setDrawn(true),
            (error: unknown) => {
              // Cancelled on unmount: not a failure.
              if (error instanceof Error && error.name === "RenderingCancelledException") return;
              console.error("[phone-pdf] Couldn't draw a page", error);
              onFail();
            },
          );
        }, onFail);
      },
      { rootMargin: AHEAD },
    );
    observer.observe(box);
    return () => {
      observer.disconnect();
      task?.cancel();
    };
  }, [doc, number, size.width, drawn, onFail]);

  return (
    <li className="overflow-hidden border-y border-line bg-surface-raised">
      <p className="tabular flex h-9 items-center border-b border-line px-4 font-mono text-xs text-ink-muted">
        Page {number} / {count}
      </p>
      <div ref={boxRef} className="relative bg-white" style={{ aspectRatio: `${size.width} / ${size.height}` }}>
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={`Page ${number} of ${title}`}
          className={cn("block h-full w-full", !drawn && "invisible")}
        />
      </div>
    </li>
  );
}
