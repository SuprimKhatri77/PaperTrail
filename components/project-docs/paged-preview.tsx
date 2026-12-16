"use client";

import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";

import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { registerKeepHeadings } from "./keep-headings";
import { inView, scrollToTarget } from "./scroll";

/*
 * The document as real A4 pages, split by pagedjs (page breaks, page numbers,
 * contents page numbers). Each render happens off-screen at full size, then
 * the finished pages replace the old ones, scaled to the column's width.
 * Renders run one at a time; while one runs, only the newest html waits.
 *
 * Printing moves the pages under <body> and hides everything else, so the
 * browser's "Save as PDF" gets exactly the pages.
 */

export type PrintResult = "printed" | "failed" | "busy";

export type PagedPreviewHandle = {
  /**
   * Lays out any change still waiting, then opens the print dialog with
   * pages that match the text. "failed" when the latest layout failed,
   * "busy" when it didn't finish in time.
   */
  print: () => Promise<PrintResult>;
  /**
   * Scrolls the page holding the element with this id into view ("cover" for
   * the first page). Does nothing when the pages don't have it (yet).
   */
  reveal: (id: string) => void;
  /**
   * Brings the part being written into sight, unless it already is: the
   * heading itself (a part can start mid-page), or the page for a whole-page part.
   */
  follow: (id: string) => void;
};

type Previewer = import("pagedjs").Previewer;

type Job = { html: string; css: string; key: string };

/** One string for "these pages, laid out with these rules" (the css is a handful of fixed strings). */
function jobKey(html: string, css: string) {
  return `${css}\u0000${html}`;
}

/** A4 width in CSS pixels (210 mm). */
const pageWidth = 794;

export function PagedPreview({
  html,
  css,
  fontClassName,
  onRendered,
  ref,
  className,
}: {
  html: string;
  css: string;
  /** Runs on the new pages before they're shown (e.g. to fill in contents page numbers). */
  onRendered?: (pages: HTMLElement) => void;
  /** Class that defines the fallback serif font's CSS variable. */
  fontClassName?: string;
  ref?: Ref<PagedPreviewHandle>;
  className?: string;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const pagesHost = useRef<HTMLDivElement>(null);
  const current = useRef<{ previewer: Previewer; node: HTMLElement } | null>(null);
  // A render is the html with the css it's laid out with: switching between the proposal and the report changes both.
  const queue = useRef<{ running: boolean; next: Job | null }>({ running: false, next: null });
  const alive = useRef(true);
  const timer = useRef<number | undefined>(undefined);
  const startNow = useRef<() => void>(() => {});
  // What the pages show and what failed, for print() to wait on (as job keys: css and html together).
  const key = jobKey(html, css);
  const latest = useRef(key);
  const renderedRef = useRef<string | null>(null);
  const failedRef = useRef<string | null>(null);
  const [rendered, setRendered] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [pages, setPages] = useState(0);
  const [scale, setScale] = useState(0.5);

  const upToDate = !running && rendered === key;
  const busy = !upToDate && failed !== key;

  useImperativeHandle(ref, () => ({
    reveal(id) {
      const host = pagesHost.current;
      const target = id === "cover" ? host?.querySelector(".pagedjs_page") : host?.querySelector(`[id="${CSS.escape(id)}"]`);
      const page = target?.closest(".pagedjs_page") ?? target;
      // Below the sticky status bar (h-9), with a little air.
      if (page) scrollToTarget(page, 48);
    },
    follow(id) {
      const host = pagesHost.current;
      const target = id === "cover" ? host?.querySelector(".pagedjs_page") : host?.querySelector(`[id="${CSS.escape(id)}"]`);
      if (!target || inView(target)) return;
      // A heading: a little of the page above it shows too. A front page or the cover: its page.
      if (/^H[2-4]$/.test(target.tagName)) scrollToTarget(target, 96);
      else scrollToTarget(target.closest(".pagedjs_page") ?? target, 48);
    },
    async print() {
      // Skip the typing pause and wait for the pages to catch up with the text.
      window.clearTimeout(timer.current);
      if (!queue.current.running && renderedRef.current !== latest.current) startNow.current();
      const deadline = Date.now() + 20_000;
      while (queue.current.running || (renderedRef.current !== latest.current && failedRef.current !== latest.current)) {
        if (Date.now() > deadline) return "busy";
        await new Promise((resolve) => window.setTimeout(resolve, 100));
      }
      if (failedRef.current === latest.current) return "failed";
      const node = current.current?.node;
      if (!node) return "failed";
      const host = document.createElement("div");
      host.id = "pd-print-host";
      document.body.append(host);
      host.append(node);
      document.documentElement.classList.add("pd-printing");
      const restore = () => {
        window.removeEventListener("afterprint", restore);
        document.documentElement.classList.remove("pd-printing");
        // Not if newer pages replaced these meanwhile (Safari keeps running while its print dialog is open).
        if (current.current?.node === node) pagesHost.current?.append(node);
        host.remove();
      };
      window.addEventListener("afterprint", restore);
      window.print();
      return "printed";
    },
  }));

  // Fit the A4 pages to the column.
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setScale(Math.min(1, (entry.contentRect.width - 32) / pageWidth)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const state = queue.current;
    const job = { html, css, key: jobKey(html, css) };
    latest.current = job.key;
    state.next = job;

    async function drain() {
      if (state.running) return;
      state.running = true;
      setRunning(true);
      while (state.next !== null && alive.current) {
        const next = state.next;
        state.next = null;
        try {
          await render(next);
          renderedRef.current = next.key;
          setRendered(next.key);
        } catch (error) {
          console.error(error);
          failedRef.current = next.key;
          setFailed(next.key);
        }
      }
      state.running = false;
      setRunning(false);
    }

    async function render({ html: content, css: styles }: Job) {
      const pagedjs = await import("pagedjs");
      registerKeepHeadings(pagedjs);
      const { Previewer } = pagedjs;
      // Off-screen but laid out: pagedjs measures as it splits.
      const stage = document.createElement("div");
      stage.className = cn("pd-stage", fontClassName);
      stage.setAttribute("aria-hidden", "true");
      document.body.append(stage);
      const previewer = new Previewer();
      try {
        const template = document.createElement("template");
        template.innerHTML = content;
        const flow = await previewer.preview(template.content, [{ [window.location.href]: styles }], stage);
        // Left the page meanwhile: take this renderer's styles out of <head> again.
        if (!alive.current) {
          previewer.polisher.destroy();
          return;
        }
        const node = stage.querySelector<HTMLElement>(".pagedjs_pages");
        if (!node) throw new Error("pagedjs drew no pages");
        node.classList.add(...(fontClassName ? fontClassName.split(" ") : []));
        onRendered?.(node);
        // Swap: the new pages in, the old renderer's styles out.
        pagesHost.current?.replaceChildren(node);
        current.current?.previewer.polisher.destroy();
        current.current = { previewer, node };
        setPages(flow.total);
      } catch (error) {
        previewer.polisher.destroy();
        throw error;
      } finally {
        stage.remove();
      }
    }

    startNow.current = () => void drain();
    if (state.running) return;
    // A pause while typing, so not every key press re-splits the pages.
    timer.current = window.setTimeout(() => void drain(), current.current ? 600 : 0);
    return () => window.clearTimeout(timer.current);
  }, [html, css, fontClassName, onRendered]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      current.current?.previewer.polisher.destroy();
      current.current = null;
    };
  }, []);

  return (
    <div ref={frame} className={cn("relative min-w-0", className)}>
      <div className="sticky top-0 z-10 flex h-9 items-center justify-between gap-3 border-b border-line bg-paper/90 px-4 font-mono text-[11px] text-ink-muted backdrop-blur-md">
        <span>{pages ? `${pages} ${pages === 1 ? "page" : "pages"} · A4` : "A4"}</span>
        <span className="flex items-center gap-1.5" aria-live="polite">
          {busy ? (
            <>
              <Spinner className="size-3" /> Laying out pages…
            </>
          ) : failed === key ? (
            <span className="text-danger">Couldn&apos;t lay out the pages. Keep editing; it retries.</span>
          ) : (
            "Up to date"
          )}
        </span>
      </div>
      <div className="pd-preview overflow-hidden bg-sunken/60 px-4 py-4" style={{ ["--pd-scale" as string]: scale }}>
        <div ref={pagesHost} className={cn("transition-opacity duration-200", busy && pages > 0 && "opacity-70")} />
        {!pages ? <div className="mx-auto aspect-[210/297] w-full max-w-[794px] animate-pulse bg-surface" /> : null}
      </div>
    </div>
  );
}

/**
 * Page-level rules: the off-screen stage, how pages sit in the preview, and
 * printing only the pages. Rendered once by the editor.
 */
export const pagedPreviewGlobalCss = `
.pd-stage { position: absolute; left: -10000px; top: 0; width: ${pageWidth}px; visibility: hidden; pointer-events: none; }
.pd-preview .pagedjs_pages { zoom: var(--pd-scale); display: flex; flex-direction: column; align-items: center; gap: 16px; }
.pd-preview .pagedjs_page { background: #fff; box-shadow: 0 1px 3px rgb(0 0 0 / 0.12), 0 0 0 1px rgb(0 0 0 / 0.06); }
#pd-print-host { display: none; }
@media print {
  html.pd-printing body > *:not(#pd-print-host) { display: none !important; }
  /* pagedjs's print rules size pages as 100% of their parent, expecting <body>; the host passes that height on. */
  html.pd-printing #pd-print-host { display: block; width: 100%; height: 100%; }
  html.pd-printing, html.pd-printing body { background: #fff !important; }
  /* The grey [placeholders] are for the preview; the printed pages leave the empty details blank. */
  html.pd-printing .pd-placeholder { display: none !important; }
}
`;
