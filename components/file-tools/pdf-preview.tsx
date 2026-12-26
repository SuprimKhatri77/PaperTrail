"use client";

import { ArrowLeft, ArrowRight, SquaresFour } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

import { Spinner } from "@/components/ui/spinner";
import { openForDrawing, pageThumbnail } from "@/lib/file-tools/pdf";
import { cn } from "@/lib/utils";

/*
 * A made PDF's pages, before it's downloaded: every page as a numbered thumbnail, drawn one after another, and a
 * page opened large with previous / next (or ← / →) to flip through like slides. Nothing leaves the browser.
 */

const MAX_PAGES = 120;
const THUMB = 180;
const LARGE = 900;

export function PdfPreview({ blob, title = "Preview" }: { blob: Blob; title?: string }) {
  const [pages, setPages] = useState<{ blob: Blob; count: number; thumbs: string[] }>({ blob, count: 0, thumbs: [] });
  const [open, setOpen] = useState<{ blob: Blob; page: number } | null>(null);
  const [large, setLarge] = useState<{ key: string; url: string } | null>(null);
  // A new PDF starts over (state for an older blob is ignored rather than reset in an effect).
  const current = pages.blob === blob ? pages : { blob, count: 0, thumbs: [] };
  const opened = open?.blob === blob ? open.page : null;

  useEffect(() => {
    let stopped = false;
    let close: (() => Promise<void>) | undefined;
    (async () => {
      try {
        const drawing = await openForDrawing(blob);
        close = drawing.close;
        const count = drawing.doc.numPages;
        const thumbs: string[] = [];
        if (!stopped) setPages({ blob, count, thumbs: [] });
        for (let page = 1; page <= Math.min(count, MAX_PAGES) && !stopped; page++) {
          thumbs.push(await pageThumbnail(drawing.doc, page, THUMB));
          if (!stopped) setPages({ blob, count, thumbs: [...thumbs] });
        }
      } catch {
        // A preview is a nicety; the download still works.
      }
    })();
    return () => {
      stopped = true;
      void close?.();
    };
  }, [blob]);

  useEffect(() => {
    if (opened === null) return;
    let stopped = false;
    let close: (() => Promise<void>) | undefined;
    (async () => {
      try {
        const drawing = await openForDrawing(blob);
        close = drawing.close;
        const url = await pageThumbnail(drawing.doc, opened, LARGE);
        if (!stopped) setLarge({ key: `${opened}`, url });
      } catch {
        // Shown as the thumbnail, scaled up, instead.
      }
    })();
    return () => {
      stopped = true;
      void close?.();
    };
  }, [blob, opened]);

  const shown = Math.min(current.count, MAX_PAGES);
  const go = (page: number) => setOpen({ blob, page: Math.min(Math.max(1, page), shown) });

  return (
    <section aria-label={title} className="grid gap-3 border border-lp-line bg-paper p-3 sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="font-mono text-[11.5px] text-ink-muted">
          {title}
          {current.count ? ` · ${current.count} ${current.count === 1 ? "page" : "pages"}` : ""}
        </p>
        {opened !== null ? (
          <button
            type="button"
            onClick={() => setOpen(null)}
            className="inline-flex items-center gap-1.5 font-mono text-[11.5px] text-ink-muted underline underline-offset-4 hover:text-ink"
          >
            <SquaresFour size={13} aria-hidden />
            all pages
          </button>
        ) : null}
      </div>

      {opened !== null ? (
        <div
          className="grid gap-3"
          tabIndex={-1}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") go(opened - 1);
            if (event.key === "ArrowRight") go(opened + 1);
            if (event.key === "Escape") setOpen(null);
          }}
        >
          <div className="grid min-h-60 place-items-center bg-lp-panel p-2 sm:p-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- a page drawn in the browser */}
            <img
              src={large?.key === `${opened}` ? large.url : current.thumbs[opened - 1]}
              alt={`Page ${opened}`}
              className="max-h-[70vh] w-auto max-w-full border border-lp-line bg-white shadow-[0_8px_24px_-16px_rgb(0_0_0/0.4)]"
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => go(opened - 1)}
              disabled={opened <= 1}
              className="inline-flex h-9 items-center gap-1.5 border border-lp-line px-3 text-[13px] text-ink transition-colors hover:bg-lp-panel disabled:opacity-30"
            >
              <ArrowLeft size={14} aria-hidden /> Previous
            </button>
            <p className="font-mono text-[12px] text-ink-muted" aria-live="polite">
              Page {opened} of {current.count}
            </p>
            <button
              type="button"
              onClick={() => go(opened + 1)}
              disabled={opened >= shown}
              className="inline-flex h-9 items-center gap-1.5 border border-lp-line px-3 text-[13px] text-ink transition-colors hover:bg-lp-panel disabled:opacity-30"
            >
              Next <ArrowRight size={14} aria-hidden />
            </button>
          </div>
        </div>
      ) : (
        <ol className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: shown || 1 }, (_, index) => {
            const thumb = current.thumbs[index];
            return (
              <li key={index}>
                <button
                  type="button"
                  disabled={!thumb}
                  onClick={() => go(index + 1)}
                  aria-label={`Open page ${index + 1}`}
                  className="group grid w-full gap-1.5 text-left"
                >
                  <span
                    className={cn(
                      "grid aspect-[1/1.414] place-items-center overflow-hidden border border-lp-line bg-white transition-[border-color,transform] duration-200 ease-out",
                      thumb && "group-hover:-translate-y-0.5 group-hover:border-ink/40",
                    )}
                  >
                    {thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element -- a page drawn in the browser
                      <img src={thumb} alt="" className="size-full object-contain" />
                    ) : (
                      <Spinner className="size-3.5 text-ink-muted" />
                    )}
                  </span>
                  <span className="text-center font-mono text-[11px] text-ink-muted">{index + 1}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {current.count > MAX_PAGES && opened === null ? (
        <p className="font-mono text-[11.5px] text-ink-muted">
          The first {MAX_PAGES} pages are shown; all {current.count} are in the file.
        </p>
      ) : null}
    </section>
  );
}
