"use client";

import {
  type PointerEvent as ReactPointerEvent,
  type Ref,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import { Spinner } from "@/components/ui/spinner";
import { checkPrintPass, type PrintPass } from "@/lib/print-pass/client";
import { figureSize, resizedPercent } from "@/lib/project-docs/images";
import type { DocKind } from "@/lib/project-docs/model";
import { reportError } from "@/lib/report-error";
import { cn } from "@/lib/utils";
import { registerKeepHeadings } from "./keep-headings";
import { loadPageFonts } from "./page-fonts";
import { inView, scrollToTarget } from "./scroll";

/*
 * The document as real A4 pages, split by pagedjs (page breaks, page numbers,
 * contents page numbers). Each render happens off-screen at full size, then
 * the finished pages replace the old ones, scaled to the column's width.
 * Renders run one at a time; while one runs, only the newest html waits.
 *
 * With onResizeFigure, clicking a figure's picture or drawn diagram selects
 * it: a box with corner handles sits over it (outside the pages, so it never
 * prints) and dragging a handle resizes it live, saving the size on release.
 * Delete or Backspace then takes a picture out (onRemoveFigureImage); a
 * diagram goes in its editor.
 *
 * Printing moves the pages under <body> and hides everything else, so the
 * browser's "Save as PDF" gets exactly the pages.
 */

/** Whether a key goes to a field being typed in, not to the selected figure. */
function typing(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/**
 * What a figure shows in the pages, to select and size: a picture, or a drawn diagram (an image, or a use case
 * diagram's SVG). The figure says how its size counts (html.ts): `data-resize` "width", a share of the text width,
 * or "scale", a share of its full size; and `data-percent`.
 */
const sizable = ".pd-figure[data-resize] > :is(img, svg)";
export type FigureResize = "width" | "scale";

export type PrintResult = "printed" | "failed" | "busy" | "refused";

export type PagedPreviewHandle = {
  /**
   * Lays out any change still waiting, then opens the print dialog with
   * pages that match the text. "failed" when the latest layout failed,
   * "busy" when it didn't finish in time, "refused" when the server's pass
   * for this print didn't check out (lib/print-pass).
   */
  print: (options: { unlocked?: boolean; pass?: PrintPass }) => Promise<PrintResult>;
  /**
   * Lays out any change still waiting and says whether the pages are ready to print: asked before a code is spent
   * on a print, so a layout that fails or takes too long doesn't use up a download.
   */
  ready: () => Promise<"ready" | "failed" | "busy">;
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

/** The watermark's tile: tiled diagonal text, the same on screen and in a print the server didn't unlock. */
const markTile = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='397' height='320'><g transform='rotate(-30 198 160)' text-anchor='middle' font-family='Arial, sans-serif' fill='rgb(190,30,30)'><text x='198' y='156' font-size='26' font-weight='700' fill-opacity='0.15'>Hernehoraa preview</text><text x='198' y='180' font-size='12' font-weight='600' fill-opacity='0.16'>Clean copy with a code: hernehoraa.com/pricing</text></g></svg>`,
)}")`;

/**
 * Every declaration is inline and !important, which no stylesheet can override: hiding the watermark takes editing
 * or deleting each page's element, and the observer in PagedPreview puts those back.
 */
const markStyle = [
  "position: absolute",
  "inset: 0",
  "z-index: 5",
  "display: block",
  "visibility: visible",
  "opacity: 1",
  "pointer-events: none",
  "transform: none",
  "filter: none",
  "clip-path: none",
  "background-color: transparent",
  `background-image: ${markTile}`,
  "background-repeat: repeat",
  "background-size: auto",
  "-webkit-print-color-adjust: exact",
  "print-color-adjust: exact",
]
  .map((declaration) => `${declaration} !important`)
  .join("; ");

/**
 * Gives each page its watermark element, or puts back one that was removed or restyled.
 *
 * Workaround, labelled: the watermark lives in the browser, so someone set on it can still script it away (or copy
 * the pages out) and print. This only makes that real work instead of one class in the developer tools; a copy
 * printed without the watermark still comes out blank (scrambleCss). Card f6c9d02e has the options weighed.
 */
function stampPages(pages: HTMLElement, jokes: string[][]) {
  for (const [index, page] of pages.querySelectorAll<HTMLElement>(".pagedjs_page").entries()) {
    // This page's blank-print joke (scrambleCss shows it), on the page itself: still right when a script wraps or
    // reorders the pages, where counting siblings would give every page the first one.
    const joke = jokes[index % jokes.length]!.join("\n");
    if (page.getAttribute("data-pd-joke") !== joke) page.setAttribute("data-pd-joke", joke);
    let mark = page.querySelector<HTMLElement>(":scope > [data-pd-mark]");
    if (!mark) {
      mark = document.createElement("div");
      mark.setAttribute("data-pd-mark", "");
      mark.setAttribute("aria-hidden", "true");
      page.append(mark);
    }
    if (mark.getAttribute("style") !== markStyle) mark.setAttribute("style", markStyle);
  }
}

/**
 * Every print the writer didn't start after a code (Ctrl+P, or a script that copies the pages out and prints them)
 * comes out as blank pages, each with a joke (kindJokes, then blankPageJokes, in turn: stampPages) and where the clean PDF is: the text and
 * pictures aren't in that PDF at all. The screen is untouched. Only print() below switches it off, with a flag no
 * other script can reach, so it doesn't matter who calls the browser's print.
 *
 * The rules are !important in a cascade layer put first in <head>: an important declaration in an earlier layer
 * beats one in any later layer or in no layer, so a stylesheet added to undo them loses. A copy of the page's styles
 * in another tab carries them along.
 *
 * Workaround, labelled: like the watermark, it lives in the browser, so someone set on it can still script around
 * it (or take screenshots). It turns "paste five lines" into real work. Card f6c9d02e has the options that were
 * weighed (a server-made PDF doesn't stop a copied preview either).
 */
const blankPageJokes = [
  // Nepali: "Planning to steal, are you?"
  ["Chorne horaa??? 🤨"],
  // Nepali: "You pressed Ctrl+P, but where's the code?"
  ["Ctrl+P ta thichyau,", "code chai khai?"],
  ["This page intentionally left blank.", "Just like the payment."],
  ["Your supervisor is going to love this one. 😌"],
  ["Shortcut taken ✅", "Clean report ✅"],
  ["Printer ink saved: 100%", "Report printed: 0%"],
  ["Error 402: Payment Required", "(yes, that's a real HTTP code)"],
  // Nepali: "Showing this in the viva?" (the project defense)
  ["Viva ma yo dekhaune? 💀"],
  ["Roses are red,", "this page is white,", "grab a code,", "and sleep well tonight."],
  ["Loading clean report…", "████░░░░░░ 40%", "(just kidding, it's 0%)"],
  ["Achievement unlocked 🏆", "Printed a whole report of nothing"],
  // Nepali: "Not everything on the internet is free, dai (bro)."
  ["Internet ma sabai free hunna, dai."],
  ["Ctrl+C, Ctrl+V, Ctrl+P…", "you forgot Ctrl+Pay 👀"],
  ["Breaking news:", "student prints a stack of blank pages,", "calls it minimalist design."],
  ["Dear printer,", "sorry for wasting your time.", "— Hernehoraa"],
  // Nepali: "Bro, this is a blank page."
  ["Bhai, yo ta khali pana ho. 📄"],
  ["Fun fact:", "stealing this took longer", "than buying it would have."],
  ["404: Report not found"],
  ["Ctrl+Z won't save you now."],
  ["Terms and conditions apply.", "(mostly: get a code)"],
];

/** Jokes written for the document being printed, shown before the general ones (stampPages puts them on the pages). */
const kindJokes: Record<DocKind, string[][]> = {
  proposal: [
    ["Feasibility study:", "Technical feasibility ✅", "Operational feasibility ✅", "Economic feasibility ❌"],
    ["Existing system: this page.", "Proposed system: you pay, it prints."],
    ["Expected outcome: a proposal.", "Actual outcome: a proposal", "to buy a code."],
    ["Budget: Rs 0", "Result: exactly what you paid for."],
    ["Methodology: Agile", "Sprint 1: press Ctrl+P", "Sprint 2: regret"],
    ["Literature review:", "no literature was harmed", "in the making of this page."],
    ["Supervisor's remarks:", "See me."],
    ["Scope and limitations:", "Scope: none.", "Limitations: see scope."],
  ],
  report: [
    ["Chapter 1: Introduction", "Chapter 2: there is no chapter 2"],
    ["Abstract:", "so abstract it's invisible."],
    ["Plagiarism check: 0% ✅", "(there's nothing to check)"],
    ["Declaration:", "I declare this page is my own work.", "It's blank, so that's technically true."],
    ["List of figures:", "Figure 1.1: this page"],
    ["Acknowledgement:", "We'd like to thank absolutely no one", "for this page."],
    ["Test case: print without a code", "Expected: report", "Actual: this", "Status: FAIL ❌"],
    ["Future enhancements:", "text."],
    ["Conclusion:", "this report concluded", "before it began."],
  ],
  internship: [
    ["Organization profile:", "a company that pays its interns", "more than you paid for this PDF."],
    ["Roles and responsibilities:", "1. Make the tea ✅", "2. Print the report ❌"],
    ["Skills gained:", "Teamwork ✅ · Git ✅", "Paying for things ❌"],
    ["Mentor's feedback:", "\u201cShows initiative.\u201d", "(just not the right kind)"],
    ["Internship: unpaid.", "This report: also unpaid. 👀"],
    ["Challenges faced:", "this page."],
    ["Lessons learned:", "Ctrl+P is not a payment method."],
    ["Logbook, day 61:", "printed the report.", "it was blank."],
  ],
};

/** The jokes, in turn, for a page of this document (or of any, without one). */
function jokesFor(kind: DocKind | undefined) {
  return kind ? [...kindJokes[kind], ...blankPageJokes] : blankPageJokes;
}

/** CSS string content: lines joined by line breaks (shown by white-space: pre). */
function cssLines(lines: string[]) {
  return lines.map((line) => JSON.stringify(line)).join(' "\\A" ');
}

/** One joke a page, in turn, under `scope` (none: every page). */
function jokeRules(jokes: string[][], scope = "") {
  return jokes
    .map(
      (joke, index) =>
        `  ${scope}.pagedjs_page:nth-child(${jokes.length}n+${index + 1})::after { content: ${cssLines([...joke, "", "Get the clean PDF at hernehoraa.com/pricing"])} !important; }`,
    )
    .join("\n");
}

const scrambleCss = `@layer pd-print-guard { @media print {
  .pagedjs_page { position: relative !important; }
  /* Several ways at once, so forcing one back (say, visibility in inline styles) still draws nothing into the PDF. */
  .pagedjs_page * { visibility: hidden !important; }
  .pagedjs_page > * { content-visibility: hidden !important; opacity: 0 !important; }
  /*
   * A white cover over the whole page, with the joke on it. A pseudo-element can't be given inline styles, and at the
   * top z-index, last in the page, nothing in the page can be raised above it. Exact colour keeps it printed with
   * "Background graphics" off.
   */
  .pagedjs_page::after {
    position: absolute !important; inset: 0 !important; z-index: 2147483647 !important; display: flex !important;
    align-items: center !important; justify-content: center !important; white-space: pre !important;
    text-align: center !important; font: 700 26px/1.6 Arial, sans-serif !important; color: #000 !important;
    background: #fff !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
    visibility: visible !important; opacity: 1 !important; transform: none !important; filter: none !important;
    clip-path: none !important; mask: none !important;
  }
${jokeRules(blankPageJokes)}
  /* The page's own joke (stampPages), when it has one: more specific, so it wins in this layer. */
  .pagedjs_page.pagedjs_page[data-pd-joke]::after { content: attr(data-pd-joke) "\\A\\A" "Get the clean PDF at hernehoraa.com/pricing" !important; }
} }`;

/** Set only while print() has the dialog open for a print the server allowed. */
let allowedPrint = false;
let scramble: HTMLStyleElement | null = null;
let scrambleUsers = 0;
let stopScramble: (() => void) | null = null;

/** Puts the scramble rules back as they were, first in <head>, unless an allowed print is open. */
function keepScramble({ fresh = false } = {}) {
  if (allowedPrint) return;
  // A fresh element also undoes edits made through the stylesheet object, which change no markup.
  if (!scramble || fresh) {
    scramble?.remove();
    scramble = document.createElement("style");
  }
  if (scramble.textContent !== scrambleCss) scramble.textContent = scrambleCss;
  for (const name of scramble.getAttributeNames()) scramble.removeAttribute(name);
  if (document.head.firstChild !== scramble) document.head.prepend(scramble);
  scramble.disabled = false;
}

/** Keeps the scramble rules in place while a preview is mounted. */
function guardPrints() {
  scrambleUsers++;
  if (!stopScramble) {
    keepScramble();
    const watch = new MutationObserver(() => keepScramble());
    watch.observe(document.head, { childList: true, subtree: true, characterData: true, attributes: true });
    const beforePrint = () => keepScramble({ fresh: true });
    window.addEventListener("beforeprint", beforePrint);
    stopScramble = () => {
      watch.disconnect();
      window.removeEventListener("beforeprint", beforePrint);
      scramble?.remove();
      scramble = null;
    };
  }
  return () => {
    scrambleUsers--;
    if (scrambleUsers === 0) {
      stopScramble?.();
      stopScramble = null;
    }
  };
}

/** A4 width in CSS pixels (210 mm). */
const pageWidth = 794;

export function PagedPreview({
  html,
  css,
  textWidth,
  fontClassName,
  onRendered,
  onResizeFigure,
  onRemoveFigureImage,
  onRenameGanttTask,
  jokes,
  ref,
  className,
}: {
  html: string;
  /** The document being written, for its own blank-page jokes in a print the writer didn't start. */
  jokes?: DocKind;
  css: string;
  /** The text's width in inches (its format's), which a figure's width is a share of. */
  textWidth: number;
  /** Runs on the new pages before they're shown (e.g. to fill in contents page numbers). */
  onRendered?: (pages: HTMLElement) => void;
  /** Class that defines the fallback serif font's CSS variable. */
  fontClassName?: string;
  /**
   * Turns on resizing figures by dragging; gets the block id, the new size (20–100) and what it's a share of
   * (FigureResize).
   */
  onResizeFigure?: (blockId: string, percent: number, resize: FigureResize) => void;
  /** Delete or Backspace on a selected picture takes it out. */
  onRemoveFigureImage?: (blockId: string) => void;
  /** Turns on renaming a Gantt chart's tasks by clicking them in the pages; gets the figure, the task and its new name. */
  onRenameGanttTask?: (blockId: string, taskId: string, name: string) => void;
  ref?: Ref<PagedPreviewHandle>;
  className?: string;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const pagesHost = useRef<HTMLDivElement>(null);
  const current = useRef<{ previewer: Previewer; node: HTMLElement } | null>(null);
  // The blank-print jokes stampPages puts on these pages: this document's first.
  const pageJokes = useRef(jokesFor(jokes));
  // Puts back a watermark taken off the pages, except while an unlocked (paid) print is open.
  const guard = useRef<MutationObserver | null>(null);
  const unlocking = useRef(false);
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
  const preview = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  // Where the selected image is, in the preview's own pixels, and its percent while dragging.
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const dragging = useRef(false);
  // A Gantt chart name being renamed in place: an input over its cell, styled like it.
  const [naming, setNaming] = useState<{
    cell: HTMLElement;
    blockId: string;
    taskId: string;
    value: string;
    box: { left: number; top: number; width: number; height: number };
    font: { family: string; size: number; weight: string; paddingLeft: number };
    /** The zoom it was placed at: a new zoom moves the cell from under the input, which then goes. */
    scale: number;
  } | null>(null);
  const namingDone = useRef(false);

  function selectedImage(id: string | null) {
    if (!id) return null;
    return (
      pagesHost.current?.querySelector<HTMLImageElement | SVGSVGElement>(
        `[id="b-${CSS.escape(id)}"] > :is(img, svg)`,
      ) ?? null
    );
  }
  /** How the selected figure's size counts (FigureResize), and its percent now. */
  function sizeOf(image: HTMLImageElement | SVGSVGElement) {
    const figure = image.parentElement;
    return {
      resize: (figure?.dataset.resize === "scale" ? "scale" : "width") as FigureResize,
      percent: Number(figure?.dataset.percent) || 100,
    };
  }
  /** Width and height as the pages lay it out (attributes, in page pixels: the same for an image and an SVG). */
  const sizeAttribute = (image: Element, name: "width" | "height") => Number(image.getAttribute(name)) || 0;
  function setSize(image: Element, width: number, height: number) {
    image.setAttribute("width", String(width));
    image.setAttribute("height", String(height));
  }

  /** Puts the box over the image. getBoundingClientRect is in screen pixels, zoom included. */
  function place(id: string | null) {
    const image = selectedImage(id);
    const frameRect = preview.current?.getBoundingClientRect();
    if (!image || !frameRect) return setBox(null);
    const rect = image.getBoundingClientRect();
    setBox({ left: rect.left - frameRect.left, top: rect.top - frameRect.top, width: rect.width, height: rect.height });
  }
  const placeRef = useRef(place);
  useEffect(() => {
    placeRef.current = place;
  });

  const upToDate = !running && rendered === key;
  const busy = !upToDate && failed !== key;

  /** Skips the typing pause and waits (up to 20 s) for the pages to catch up with the text. */
  async function waitForPages(): Promise<"ready" | "failed" | "busy"> {
    window.clearTimeout(timer.current);
    if (!queue.current.running && renderedRef.current !== latest.current) startNow.current();
    const deadline = Date.now() + 20_000;
    while (queue.current.running || (renderedRef.current !== latest.current && failedRef.current !== latest.current)) {
      if (Date.now() > deadline) return "busy";
      await new Promise((resolve) => window.setTimeout(resolve, 100));
    }
    if (failedRef.current === latest.current || !current.current?.node) return "failed";
    return "ready";
  }

  useImperativeHandle(ref, () => ({
    reveal(id) {
      const host = pagesHost.current;
      const target =
        id === "cover" ? host?.querySelector(".pagedjs_page") : host?.querySelector(`[id="${CSS.escape(id)}"]`);
      const page = target?.closest(".pagedjs_page") ?? target;
      // Below the sticky status bar (h-9), with a little air.
      if (page) scrollToTarget(page, 48);
    },
    follow(id) {
      const host = pagesHost.current;
      const target =
        id === "cover" ? host?.querySelector(".pagedjs_page") : host?.querySelector(`[id="${CSS.escape(id)}"]`);
      if (!target || inView(target)) return;
      // A heading: a little of the page above it shows too. A front page or the cover: its page.
      if (/^H[2-4]$/.test(target.tagName)) scrollToTarget(target, 96);
      else scrollToTarget(target.closest(".pagedjs_page") ?? target, 48);
    },
    ready: waitForPages,
    async print({ unlocked = false, pass }) {
      // A clean print needs the server's pass for it; checked first, as each pass is checked only once.
      if (!(await checkPrintPass(pass))) {
        reportError(new Error("A print pass didn't check out"));
        return "refused";
      }
      const pages = await waitForPages();
      if (pages !== "ready") return pages;
      const node = current.current?.node;
      if (!node) return "failed";
      const host = document.createElement("div");
      host.id = "pd-print-host";
      document.body.append(host);
      host.append(node);
      document.documentElement.classList.add("pd-printing");
      // The server allowed this print (its pass checked out above): not blanked until the dialog closes.
      allowedPrint = true;
      scramble?.remove();
      // A print the server unlocked (a paid code) goes without the preview's watermark, until the dialog closes.
      if (unlocked) {
        unlocking.current = true;
        node.querySelectorAll("[data-pd-mark]").forEach((mark) => mark.remove());
      }
      const restore = () => {
        window.removeEventListener("afterprint", restore);
        document.documentElement.classList.remove("pd-printing");
        allowedPrint = false;
        keepScramble();
        unlocking.current = false;
        stampPages(node, pageJokes.current);
        // Not if newer pages replaced these meanwhile (Safari keeps running while its print dialog is open).
        if (current.current?.node === node) pagesHost.current?.append(node);
        host.remove();
      };
      window.addEventListener("afterprint", restore);
      window.print();
      return "printed";
    },
  }));

  // Prints the writer didn't start come out blank (scrambleCss), with this document's jokes first.
  useEffect(() => guardPrints(), []);
  useEffect(() => {
    pageJokes.current = jokesFor(jokes);
    if (current.current) stampPages(current.current.node, pageJokes.current);
  }, [jokes]);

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
      // Only the pages' own fonts, not every font on the page (page-fonts.ts says why).
      previewer.chunker.loadFonts = () => loadPageFonts(styles, stage);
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
        stampPages(node, pageJokes.current);
        // Swap: the new pages in, the old renderer's styles out.
        pagesHost.current?.replaceChildren(node);
        current.current?.previewer.polisher.destroy();
        current.current = { previewer, node };
        guard.current?.disconnect();
        guard.current = new MutationObserver(() => {
          if (!unlocking.current) stampPages(node, pageJokes.current);
        });
        guard.current.observe(node, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ["style", "data-pd-joke"],
        });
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

  // Keep the box on its image when the scale changes or new pages replace the old ones.
  useEffect(() => {
    if (!selected) return;
    placeRef.current(selected);
    const host = pagesHost.current;
    if (!host) return;
    const observer = new MutationObserver(() => {
      if (dragging.current) return;
      if (selectedImage(selected)) placeRef.current(selected);
      else setSelected(null);
    });
    observer.observe(host, { childList: true });
    return () => observer.disconnect();
  }, [selected, scale, rendered]);

  const removeImage = useEffectEvent((blockId: string) => onRemoveFigureImage?.(blockId));

  // Esc, or a press anywhere else, lets go of the figure; Delete or Backspace takes its image out.
  useEffect(() => {
    if (!selected) return;
    const onKey = (event: KeyboardEvent) => {
      // Keys in a dialog over the pages (the diagram canvas) are that dialog's.
      if (dragging.current || (event.target instanceof Element && event.target.closest('[aria-modal="true"]'))) return;
      if (event.key === "Escape") setSelected(null);
      const image = selectedImage(selected);
      const picture = image && sizeOf(image).resize === "width";
      if ((event.key === "Delete" || event.key === "Backspace") && picture && !typing(event.target)) {
        event.preventDefault();
        removeImage(selected);
        setSelected(null);
      }
    };
    const onPress = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest("[data-figure-resize]") || target?.closest(sizable)) return;
      setSelected(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPress);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPress);
    };
  }, [selected]);

  /** Opens the input over a Gantt chart's name cell. getComputedStyle is in page pixels; the pages are zoomed by `scale`. */
  function startNaming(cell: HTMLElement) {
    const figure = cell.closest(".pd-figure");
    const frameRect = preview.current?.getBoundingClientRect();
    if (!figure?.id.startsWith("b-") || !frameRect || !cell.dataset.ganttTask) return;
    setSelected(null);
    const rect = cell.getBoundingClientRect();
    const style = getComputedStyle(cell);
    namingDone.current = false;
    setNaming({
      cell,
      blockId: figure.id.slice(2),
      taskId: cell.dataset.ganttTask,
      value: cell.textContent ?? "",
      box: { left: rect.left - frameRect.left, top: rect.top - frameRect.top, width: rect.width, height: rect.height },
      font: {
        family: style.fontFamily,
        size: parseFloat(style.fontSize) * scale,
        weight: style.fontWeight,
        paddingLeft: parseFloat(style.paddingLeft) * scale,
      },
      scale,
    });
  }

  /** Enter or a click away keeps the name, Esc drops it. Shows it in the cell at once, before the pages catch up. */
  function finishNaming(keep: boolean) {
    if (!naming || namingDone.current) return;
    namingDone.current = true;
    const name = naming.value;
    if (keep && name !== (naming.cell.textContent ?? "")) {
      naming.cell.textContent = name;
      onRenameGanttTask?.(naming.blockId, naming.taskId, name);
    }
    setNaming(null);
  }

  function drag(event: ReactPointerEvent<HTMLElement>, side: -1 | 1) {
    const image = selectedImage(selected);
    if (!image || !selected || !onResizeFigure) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    dragging.current = true;
    const startX = event.clientX;
    const startWidth = sizeAttribute(image, "width");
    const startHeight = sizeAttribute(image, "height");
    const { resize, percent: startPercent } = sizeOf(image);
    let latest = startPercent;
    setPercent(startPercent);

    const move = (next: PointerEvent) => {
      // Screen pixels to page pixels. The image is centred, so both its edges move: twice the pointer's way.
      const wide = startWidth + (2 * side * (next.clientX - startX)) / scale;
      latest = resizedPercent(startPercent, startWidth, wide);
      // A picture as the pages will size it (its height capped); a diagram in proportion to where it started.
      const size =
        resize === "width" && image instanceof HTMLImageElement
          ? figureSize({ width: image.naturalWidth, height: image.naturalHeight }, latest, textWidth)
          : {
              width: Math.round((startWidth * latest) / startPercent),
              height: Math.round((startHeight * latest) / startPercent),
            };
      setSize(image, size.width, size.height);
      setPercent(latest);
      place(selected);
    };
    const end = (done: PointerEvent) => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      dragging.current = false;
      setPercent(null);
      if (done.type === "pointercancel" || latest === startPercent) {
        setSize(image, startWidth, startHeight);
        place(selected);
        return;
      }
      // Keep the new size on the figure so a new render doesn't flash the old one; the next pages carry it.
      if (image.parentElement) image.parentElement.dataset.percent = String(latest);
      onResizeFigure(selected, latest, resize);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  }

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      guard.current?.disconnect();
      current.current?.previewer.polisher.destroy();
      current.current = null;
    };
  }, []);

  const selectedFigure = selectedImage(selected);
  const selectedPercent = selectedFigure ? sizeOf(selectedFigure).percent : 100;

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
      <div
        ref={preview}
        className="pd-preview relative overflow-hidden bg-sunken/60 px-4 py-4"
        data-resizable={onResizeFigure ? "" : undefined}
        style={{ ["--pd-scale" as string]: scale }}
        data-gantt-editable={onRenameGanttTask ? "" : undefined}
        onClick={(event) => {
          const target = event.target as Element;
          const name = onRenameGanttTask ? target.closest<HTMLElement>(".pd-gantt-name[data-gantt-task]") : null;
          if (name) return startNaming(name);
          const figure = onResizeFigure && target.closest(sizable) ? target.closest(".pd-figure") : null;
          if (figure?.id.startsWith("b-")) setSelected(figure.id.slice(2));
        }}
      >
        <div ref={pagesHost} className={cn("transition-opacity duration-200", busy && pages > 0 && "opacity-70")} />
        {naming && naming.scale === scale ? (
          <input
            data-gantt-rename
            aria-label="Task name"
            autoFocus
            value={naming.value}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => setNaming({ ...naming, value: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === "Enter") finishNaming(true);
              if (event.key === "Escape") finishNaming(false);
            }}
            onBlur={() => finishNaming(true)}
            className="absolute z-[2] bg-white text-black outline-2 outline-ink"
            style={{
              ...naming.box,
              fontFamily: naming.font.family,
              fontSize: naming.font.size,
              fontWeight: naming.font.weight,
              paddingLeft: naming.font.paddingLeft,
            }}
          />
        ) : null}
        {selected && box ? (
          <div
            data-figure-resize
            className="pointer-events-none absolute z-[1] border border-ink"
            style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
          >
            <span className="absolute top-1 left-1 bg-ink px-1.5 py-0.5 font-mono text-[10px] text-paper">
              {percent ?? selectedPercent}%
            </span>
            {(
              [
                ["-left-1.5 -top-1.5 cursor-nwse-resize", -1],
                ["-right-1.5 -top-1.5 cursor-nesw-resize", 1],
                ["-left-1.5 -bottom-1.5 cursor-nesw-resize", -1],
                ["-right-1.5 -bottom-1.5 cursor-nwse-resize", 1],
              ] as const
            ).map(([position, side]) => (
              <span
                key={position}
                data-handle={position.includes("-bottom") ? (side === 1 ? "se" : "sw") : side === 1 ? "ne" : "nw"}
                className={cn("pointer-events-auto absolute size-3 touch-none border border-ink bg-paper", position)}
                onPointerDown={(event) => drag(event, side)}
              />
            ))}
          </div>
        ) : null}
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
@media screen {
  .pd-preview[data-resizable] .pd-figure[data-resize] > :is(img, svg) { cursor: pointer; }
  .pd-preview[data-resizable] .pd-figure[data-resize] > :is(img, svg):hover { outline: 1px solid rgb(0 0 0 / 0.35); outline-offset: 2px; }
  .pd-preview[data-gantt-editable] .pd-gantt-name[data-gantt-task] { cursor: text; }
  .pd-preview[data-gantt-editable] .pd-gantt-name[data-gantt-task]:hover { outline: 1px dashed rgb(0 0 0 / 0.45); outline-offset: -2px; }
}
/* The page is what each watermark (stampPages) covers. */
.pagedjs_page { position: relative; }
#pd-print-host { display: none; }
@media print {
  html.pd-printing body > *:not(#pd-print-host) { display: none !important; }
  /* pagedjs's print rules size pages as 100% of their parent, expecting <body>; the host passes that height on. */
  html.pd-printing #pd-print-host { display: block; width: 100%; height: 100%; }
  html.pd-printing, html.pd-printing body { background: #fff !important; }
  /* The grey [placeholders] are for the preview; the printed pages leave the empty details blank. */
  html.pd-printing .pd-placeholder { display: none !important; }
  /* The browser's own print (Ctrl+P) gets a pointer to the writer's buttons, not the editor or the pages. */
  html:not(.pd-printing) body > * { display: none !important; }
  html:not(.pd-printing) body::before {
    content: "To save your pages, use Save as PDF or Word in the writer at hernehoraa.com.";
    display: block; padding: 48px; font: 16px/1.5 Arial, sans-serif; color: #000;
  }
}
`;
