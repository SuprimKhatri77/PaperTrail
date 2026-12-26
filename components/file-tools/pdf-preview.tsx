"use client";

import { ArrowLeft, ArrowRight, CaretLeft, CaretRight, SquaresFour } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";

import { Spinner } from "@/components/ui/spinner";
import { openForDrawing, pageThumbnail } from "@/lib/file-tools/pdf";
import { cn } from "@/lib/utils";

/*
 * A made PDF's pages, before it's downloaded: every page as a numbered thumbnail, drawn one after another, and a
 * page opened large with previous / next (arrows beside the page on wider screens, buttons under it and a swipe on a
 * phone, or ← / →) to flip through like slides. Nothing leaves the browser.
 */

const MAX_PAGES = 120;
const THUMB = 180;
const LARGE = 900;

type Drawing = Awaited<ReturnType<typeof openForDrawing>>;

export function PdfPreview({ blob, title = "Preview" }: { blob: Blob; title?: string }) {
  const [pages, setPages] = useState<{ blob: Blob; count: number; thumbs: string[] }>({ blob, count: 0, thumbs: [] });
  // The page open large, and the one it was turned from (shown until the new one is drawn, so nothing blinks).
  const [open, setOpen] = useState<{ blob: Blob; page: number; from: number | null } | null>(null);
  const [large, setLarge] = useState<{ blob: Blob; urls: Record<number, string> }>({ blob, urls: {} });
  // The PDF stays open while pages are turned (reading a big one again for every page is what made it slow), and
  // the pages already drawn large aren't drawn again.
  const drawing = useRef<{ blob: Blob; ready: Promise<Drawing> } | null>(null);
  const drawn = useRef<{ blob: Blob; pages: Set<number> } | null>(null);
  // A new PDF starts over (state for an older blob is ignored rather than reset in an effect).
  const current = pages.blob === blob ? pages : { blob, count: 0, thumbs: [] };
  const opened = open?.blob === blob ? open.page : null;
  const from = open?.blob === blob ? open.from : null;
  const largeUrls = large.blob === blob ? large.urls : {};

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

  // The large view's copy of the PDF, closed when the PDF changes or the preview goes.
  useEffect(
    () => () => {
      const open = drawing.current;
      drawing.current = null;
      drawn.current = null;
      void open?.ready.then((done) => done.close()).catch(() => undefined);
    },
    [blob],
  );

  // The open page drawn large, then the pages either side, so turning to them is instant.
  useEffect(() => {
    if (opened === null) return;
    let stopped = false;
    (async () => {
      if (drawing.current?.blob !== blob) drawing.current = { blob, ready: openForDrawing(blob) };
      if (drawn.current?.blob !== blob) drawn.current = { blob, pages: new Set() };
      const done = drawn.current;
      const { doc } = await drawing.current.ready;
      const last = Math.min(doc.numPages, MAX_PAGES);
      for (const page of [opened, opened + 1, opened - 1]) {
        if (stopped) return;
        if (page < 1 || page > last || done.pages.has(page)) continue;
        done.pages.add(page);
        try {
          const url = await pageThumbnail(doc, page, LARGE);
          // Decoded before it's shown, so the swap is a single frame.
          const image = new Image();
          image.src = url;
          await image.decode().catch(() => undefined);
          setLarge((previous) =>
            previous.blob === blob
              ? { blob, urls: { ...previous.urls, [page]: url } }
              : { blob, urls: { [page]: url } },
          );
        } catch {
          // Tried again the next time it's turned to; until then its thumbnail stands in.
          done.pages.delete(page);
        }
      }
    })().catch(() => {
      // Shown as the thumbnail, scaled up, instead.
    });
    return () => {
      stopped = true;
    };
  }, [blob, opened]);

  const shown = Math.min(current.count, MAX_PAGES);
  const go = (page: number) => {
    const next = Math.min(Math.max(1, page), shown);
    if (next !== opened) setOpen({ blob, page: next, from: opened });
  };
  const ready = opened !== null && Boolean(largeUrls[opened]);
  const picture =
    opened === null
      ? undefined
      : (largeUrls[opened] ?? (from !== null ? largeUrls[from] : undefined) ?? current.thumbs[opened - 1]);
  const swipe = useRef<{ x: number; y: number } | null>(null);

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
          <div
            className="relative grid min-h-60 touch-pan-y place-items-center bg-lp-panel p-2 sm:px-16 sm:py-4"
            // A swipe left or right turns the page on a phone.
            onTouchStart={(event) => {
              const touch = event.touches[0];
              swipe.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
            }}
            onTouchEnd={(event) => {
              const start = swipe.current;
              const touch = event.changedTouches[0];
              swipe.current = null;
              if (!start || !touch) return;
              const dx = touch.clientX - start.x;
              if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(touch.clientY - start.y) * 1.5)
                go(opened + (dx < 0 ? 1 : -1));
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- a page drawn in the browser */}
            <img
              src={picture}
              alt={`Page ${opened}`}
              className="max-h-[70vh] w-auto max-w-full border border-lp-line bg-white shadow-[0_8px_24px_-16px_rgb(0_0_0/0.4)]"
            />
            {!ready ? (
              <Spinner className="absolute top-3 right-3 size-3.5 text-ink-muted" aria-label="Drawing the page" />
            ) : null}
            <SideArrow side="previous" onClick={() => go(opened - 1)} disabled={opened <= 1} />
            <SideArrow side="next" onClick={() => go(opened + 1)} disabled={opened >= shown} />
          </div>
          <div className="flex items-center justify-between gap-3 sm:justify-center">
            <button
              type="button"
              onClick={() => go(opened - 1)}
              disabled={opened <= 1}
              className="inline-flex h-9 items-center gap-1.5 border border-lp-line px-3 text-[13px] text-ink transition-colors hover:bg-lp-panel disabled:opacity-30 sm:hidden"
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
              className="inline-flex h-9 items-center gap-1.5 border border-lp-line px-3 text-[13px] text-ink transition-colors hover:bg-lp-panel disabled:opacity-30 sm:hidden"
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

/** An arrow on the page's left or right edge, on wider screens (a phone has the buttons under the page). */
function SideArrow({ side, onClick, disabled }: { side: "previous" | "next"; onClick: () => void; disabled: boolean }) {
  const Icon = side === "previous" ? CaretLeft : CaretRight;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={side === "previous" ? "Previous page" : "Next page"}
      className={cn(
        "absolute top-1/2 hidden size-10 -translate-y-1/2 place-items-center border border-lp-line bg-paper/90 text-ink shadow-[0_4px_14px_-8px_rgb(0_0_0/0.35)] backdrop-blur-sm transition-[opacity,background-color,transform] duration-150 hover:bg-paper active:scale-95 disabled:pointer-events-none disabled:opacity-0 sm:grid",
        side === "previous" ? "left-3" : "right-3",
      )}
    >
      <Icon size={18} weight="bold" aria-hidden />
    </button>
  );
}
