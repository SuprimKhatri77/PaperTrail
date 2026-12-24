"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowsClockwise,
  ArrowUp,
  CheckCircle,
  FilePdf,
  Keyboard,
  Play,
  Plus,
  PresentationChart,
  Trash,
} from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Dialog } from "radix-ui";
import { toast } from "sonner";

import { Corners } from "@/components/landing/frame";
import { LogoMark } from "@/components/logo";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import { Tip } from "@/components/ui/tooltip";
import { drawingOf, svgDataUrl } from "@/lib/project-docs/canvas";
import { mimeOf, type StoredImage } from "@/lib/project-docs/images";
import { plainText } from "@/lib/project-docs/markup";
import type { ProjectDoc, Section } from "@/lib/project-docs/model";
import {
  type Deck,
  deckFileName,
  defaultTheme,
  figureOfSlide,
  pointsFromText,
  pointsText,
  type ReportFigure,
  reportFigures,
  type Slide,
  slideEdits,
  slidesFromReport,
  type SlideTheme,
} from "@/lib/project-docs/slides";
import { loadDeck, loadDraft, loadImages, saveDeck } from "@/lib/project-docs/storage";
import { writerHref } from "@/lib/project-docs/universities";
import { drawUseCases } from "@/lib/project-docs/use-case";
import { cn } from "@/lib/utils";
import { SlidePresenter } from "./slide-presenter";
import { ThemeButton } from "./slide-theme";
import { type SlideFigure, SlideView, slideCss, slidePrintCss } from "./slide-view";
import { useLatest } from "./undo";

/*
 * The defense slides: a deck built from the report draft saved in this
 * browser (lib/project-docs/slides.ts), beside it the slides in order, and
 * the open slide large with its title and points to edit under it. The deck
 * saves itself next to the drafts (IndexedDB); it downloads as PowerPoint or
 * prints to PDF. Figures come from the report as it is now, so a diagram
 * redrawn there shows here too.
 */

type SaveState = "idle" | "saving" | "saved" | "error";

/** A stored image plus the object URL the slides show it with. */
type LoadedImage = StoredImage & { url: string };

function withUrl(image: StoredImage): LoadedImage {
  const blob = new Blob([image.data as Uint8Array<ArrayBuffer>], { type: mimeOf(image.type) });
  return { ...image, url: URL.createObjectURL(blob) };
}

/** As the writer's own (editor.tsx), which this page doesn't load: it would bring the whole writer. */
function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Give the download a moment to start before the URL goes.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * The picture each of the report's figures shows on a slide, by the figure's id: its canvas drawing, a use case
 * diagram drawn from its lists, or its image. Worked out when the report or its images change, not on every edit to
 * the slides.
 */
function picturesOf(doc: ProjectDoc, images: ReadonlyMap<string, LoadedImage>) {
  const pictures = new Map<string, SlideFigure>();
  const walk = (sections: Section[]) => {
    for (const section of sections) {
      for (const block of section.blocks) {
        if (block.type !== "figure" || block.gantt) continue;
        const drawing = drawingOf(block);
        const drawn =
          drawing ?? (block.diagram?.kind === "useCase" ? drawUseCases(block.diagram, doc.details.title) : null);
        const image = block.imageId ? images.get(block.imageId) : undefined;
        const picture = drawn ? { ...drawn, url: svgDataUrl(drawn.svg) } : image;
        if (picture) {
          pictures.set(block.id, { kind: "image", url: picture.url, width: picture.width, height: picture.height });
        }
      }
      walk(section.children);
    }
  };
  walk(doc.sections);
  return pictures;
}

/** What each figure slide shows, from the report as it is now. */
function figuresOf(deck: Deck, doc: ProjectDoc, pictures: ReadonlyMap<string, SlideFigure>) {
  const figures = new Map<string, SlideFigure>();
  for (const slide of deck.slides) {
    if (slide.layout !== "figure" && slide.layout !== "gantt") continue;
    const block = figureOfSlide(doc, slide);
    if (!block) {
      figures.set(slide.id, { kind: "missing", message: "This figure is no longer in the report." });
    } else if (slide.layout === "gantt") {
      figures.set(
        slide.id,
        block.gantt
          ? { kind: "gantt", gantt: block.gantt }
          : { kind: "missing", message: "This figure is no longer a Gantt chart in the report." },
      );
    } else {
      figures.set(
        slide.id,
        pictures.get(block.id) ?? { kind: "missing", message: "This figure has no picture in the report yet." },
      );
    }
  }
  return figures;
}

export function SlidesEditor() {
  const [loaded, setLoaded] = useState(false);
  const [doc, setDoc] = useState<ProjectDoc | null>(null);
  const [deck, setDeck] = useState<Deck | null>(null);
  const [images, setImages] = useState(new Map<string, LoadedImage>());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [exporting, setExporting] = useState(false);
  // The copy of the slides to print is on the page (until the print dialog closes), and the button waits for it.
  const [printing, setPrinting] = useState(false);
  const [preparing, setPreparing] = useState(false);
  // Present mode (the slide it starts on), and the list of keys.
  const [presentFrom, setPresentFrom] = useState<number | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  // The dialog that asks which figures the new slides get.
  const [rebuildOpen, setRebuildOpen] = useState(false);
  const latestDeck = useLatest(deck);
  // Another tab of this page saved the slides: this one is out of date and stops saving (as the writer does).
  const [stale, setStale] = useState(false);
  const staleNow = useLatest(stale);
  const channel = useRef<{ tab: string; channel: BroadcastChannel } | null>(null);
  // Set by the student's edits (and a new deck), so loading one isn't saved straight back.
  const dirty = useRef(false);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    // Made here, not during render: the page is prerendered. Its own channel, so a slides save doesn't make the
    // writer stale and a report save doesn't make the slides so.
    const tab = crypto.randomUUID();
    const opened = new BroadcastChannel("papertrail-project-docs-slides");
    opened.onmessage = (event: MessageEvent<{ tab?: string }>) => {
      if (event.data?.tab && event.data.tab !== tab) setStale(true);
    };
    channel.current = { tab, channel: opened };
    return () => {
      opened.close();
      channel.current = null;
    };
  }, []);

  /** Saves the slides and tells other tabs, so they know they're out of date. */
  async function persist(saving: Deck) {
    await saveDeck(saving);
    channel.current?.channel.postMessage({ tab: channel.current.tab });
  }

  // Each time the page shows (Next keeps it mounted, hidden, after leaving): the report may have changed meanwhile.
  useEffect(() => {
    let live = true;
    (async () => {
      const [report, stored, saved] = await Promise.all([loadDraft("report"), loadImages(), loadDeck()]);
      if (!live) return;
      setImages(new Map([...stored].map(([id, image]) => [id, withUrl(image)])));
      setDoc(report);
      const opened = saved ?? (report ? slidesFromReport(report) : null);
      setDeck(opened);
      // A deck just made is saved straight away, so it's what the next visit compares the report with.
      if (!saved && opened) {
        setSaveState("saving");
        persist(opened)
          .then(() => setSaveState("saved"))
          .catch((error) => {
            console.error(error);
            setSaveState("error");
          });
      }
      setSelectedId((current) =>
        opened?.slides.some((slide) => slide.id === current) ? current : (opened?.slides[0]?.id ?? null),
      );
    })()
      .catch((error) => {
        console.error(error);
        toast.error("This browser blocked reading your drafts (private window?).");
      })
      .finally(() => live && setLoaded(true));
    return () => {
      live = false;
    };
  }, []);

  // Object URLs of the images, let go when they're replaced and on leaving.
  useEffect(() => {
    return () => {
      for (const image of images.values()) URL.revokeObjectURL(image.url);
    };
  }, [images]);

  // Save a moment after the last change.
  useEffect(() => {
    if (!deck || !dirty.current || stale) return;
    setSaveState("saving");
    const timer = window.setTimeout(() => {
      dirty.current = false;
      persist(deck)
        .then(() => setSaveState("saved"))
        .catch((error) => {
          console.error(error);
          setSaveState("error");
        });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [deck, stale]);

  // Leaving (or Next hiding the page) inside that moment saves at once; the page shows how that went when it's back.
  useEffect(
    () => () => {
      if (dirty.current && latestDeck.current && !staleNow.current) {
        dirty.current = false;
        persist(latestDeck.current)
          .then(() => setSaveState("saved"))
          .catch((error) => {
            console.error(error);
            setSaveState("error");
          });
      }
    },
    [latestDeck, staleNow],
  );

  const pictures = useMemo(() => (doc ? picturesOf(doc, images) : new Map<string, SlideFigure>()), [doc, images]);
  const figures = useMemo(
    () => (deck && doc ? figuresOf(deck, doc, pictures) : new Map<string, SlideFigure>()),
    [deck, doc, pictures],
  );

  // The editor's keys: arrows to move between slides, P to present, ? for the list. Not while typing, nor under a
  // dialog or popover (which have their own keys), nor in Present mode.
  useEffect(() => {
    if (!deck) return;
    const { slides } = deck;
    const at = slides.findIndex((slide) => slide.id === selectedId);
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey) return;
      if (presentFrom !== null || shortcutsOpen) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, textarea, select, [contenteditable]:not([contenteditable=false])")) return;
      if (document.querySelector("[role=dialog], [role=menu]")) return;
      const select = (to: number) => {
        const slide = slides[Math.min(Math.max(to, 0), slides.length - 1)];
        if (slide) setSelectedId(slide.id);
      };
      if (event.altKey) {
        if (!selectedId || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
        change((all) => slideEdits.move(all, selectedId, event.key === "ArrowUp" ? -1 : 1));
      } else if (["ArrowDown", "ArrowRight", "PageDown"].includes(event.key)) select(at + 1);
      else if (["ArrowUp", "ArrowLeft", "PageUp"].includes(event.key)) select(at < 0 ? 0 : at - 1);
      else if (event.key === "Home") select(0);
      else if (event.key === "End") select(slides.length - 1);
      else if (event.key === "p" && !event.altKey && slides.length > 0) setPresentFrom(Math.max(at, 0));
      else if (event.key === "?") setShortcutsOpen(true);
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deck, selectedId, presentFrom, shortcutsOpen]);

  function change(edit: (slides: Slide[]) => Slide[]) {
    dirty.current = true;
    setDeck((current) =>
      current ? { ...current, slides: edit(current.slides), updatedAt: new Date().toISOString() } : current,
    );
  }

  function changeTheme(theme: SlideTheme) {
    dirty.current = true;
    setDeck((current) => (current ? { ...current, theme, updatedAt: new Date().toISOString() } : current));
  }

  /** Puts back a deck from before (a toast's Undo). */
  function restore(previous: Deck, select: string | null) {
    dirty.current = true;
    setDeck({ ...previous, updatedAt: new Date().toISOString() });
    setSelectedId(select);
  }

  /** Asks which figures to include; a report with none has nothing to ask. */
  function askRebuild() {
    if (!doc) return;
    if (reportFigures(doc).length === 0) rebuild();
    else setRebuildOpen(true);
  }

  function rebuild(figures?: ReadonlySet<string>) {
    if (!doc || !deck) return;
    const previous = deck;
    const previousSelected = selectedId;
    const next = { ...slidesFromReport(doc, { figures }), theme: deck.theme };
    dirty.current = true;
    setDeck(next);
    setSelectedId(next.slides[0]?.id ?? null);
    toast("Slides made again from the report", {
      description: "Your edits to the old slides went with them.",
      action: { label: "Undo", onClick: () => restore(previous, previousSelected) },
    });
  }

  /** Keeps the slides as they are, and stops saying the report changed (until it changes again). */
  function keepSlides() {
    if (!doc) return;
    dirty.current = true;
    setDeck((current) => (current ? { ...current, builtFrom: doc.updatedAt } : current));
  }

  function remove(id: string) {
    if (!deck) return;
    const previous = deck;
    const index = deck.slides.findIndex((slide) => slide.id === id);
    const removed = deck.slides[index];
    change((slides) => slideEdits.remove(slides, id));
    const neighbour = deck.slides[index + 1] ?? deck.slides[index - 1];
    setSelectedId(neighbour?.id ?? null);
    toast(`Removed "${removed?.title || "Untitled slide"}"`, {
      action: { label: "Undo", onClick: () => restore(previous, id) },
    });
  }

  function add() {
    const slide: Slide = { id: crypto.randomUUID(), layout: "points", title: "", points: [] };
    change((slides) => slideEdits.add(slides, selectedId, slide));
    setSelectedId(slide.id);
    // The new slide's title box, once it's on the page.
    window.setTimeout(() => document.getElementById(`sd-title-${slide.id}`)?.focus(), 0);
  }

  async function exportPptx() {
    if (!doc || !deck) return;
    setExporting(true);
    try {
      const [{ deckPptxBlob }, { withDiagramImages }] = await Promise.all([
        import("@/lib/project-docs/slides-pptx"),
        import("./diagram-images"),
      ]);
      const drawn = await withDiagramImages(doc, images);
      const { blob, failed } = await deckPptxBlob(deck, doc, drawn.images);
      download(blob, deckFileName(doc, "pptx"));
      toast.success("PowerPoint file downloaded", {
        description: "Opens in PowerPoint, Google Slides and Keynote. All the best for the defense (dherai nadaraunu)!",
      });
      if (failed > 0) {
        toast.warning(failed === 1 ? "A figure couldn't go in" : `${failed} figures couldn't go in`, {
          description: "Its slide says so. Add the picture there in PowerPoint.",
        });
      }
    } catch (error) {
      console.error(error);
      toast.error("Couldn't make the PowerPoint file.");
    } finally {
      setExporting(false);
    }
  }

  /** The browser's print, as the report's Save as PDF: a copy of the slides goes under <body>, one to a page. */
  async function exportPdf() {
    flushSync(() => {
      setPrinting(true);
      setPreparing(true);
    });
    try {
      const host = document.getElementById("sd-print-host");
      // The pictures are loaded before the print dialog takes its copy.
      const pictures = [...(host?.querySelectorAll("img") ?? [])];
      await Promise.all(pictures.map((image) => image.decode().catch(() => undefined)));
      document.documentElement.classList.add("sd-printing");
      const done = () => {
        window.removeEventListener("afterprint", done);
        document.documentElement.classList.remove("sd-printing");
        setPrinting(false);
      };
      window.addEventListener("afterprint", done);
      window.print();
    } finally {
      // Chrome waits in print() until the dialog closes; Safari doesn't, and keeps the copy until afterprint.
      setPreparing(false);
    }
  }

  if (!loaded) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <TopBar />
        <div className="flex flex-1 items-center justify-center gap-2 text-sm text-ink-muted">
          <Spinner /> Opening your slides…
        </div>
      </div>
    );
  }

  if (!doc || !deck) return <NoReport />;

  const project = plainText(doc.details.title).trim();
  const index = deck.slides.findIndex((slide) => slide.id === selectedId);
  const selected = index >= 0 ? deck.slides[index] : undefined;
  const total = deck.slides.length;
  const reportChanged = deck.builtFrom !== doc.updatedAt;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <style>{slideCss}</style>
      {printing
        ? createPortal(
            <>
              <style>{slidePrintCss}</style>
              <div id="sd-print-host">
                {deck.slides.map((slide, at) => (
                  <SlideView
                    key={slide.id}
                    slide={slide}
                    number={at + 1}
                    total={total}
                    project={project}
                    figure={figures.get(slide.id)}
                    theme={deck.theme}
                  />
                ))}
              </div>
            </>,
            document.body,
          )
        : null}

      <TopBar>
        <ButtonLink
          href={writerHref(undefined, "report") as Route}
          variant="ghost"
          size="sm"
          aria-label="Back to the report"
          className="max-sm:w-7 max-sm:px-0"
        >
          <ArrowLeft size={14} aria-hidden /> <span className="hidden sm:inline">Report</span>
        </ButtonLink>
        {stale ? null : <SaveStatus state={saveState} />}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Tip label="Make the slides again from the report" side="bottom">
            <Button
              variant="ghost"
              size="sm"
              onClick={askRebuild}
              aria-label="Rebuild"
              className="max-md:w-7 max-md:px-0"
            >
              <ArrowsClockwise size={14} aria-hidden /> <span className="hidden md:inline">Rebuild</span>
            </Button>
          </Tip>
          <ThemeButton theme={deck.theme ?? defaultTheme} onChange={changeTheme} />
          <Tip label="Shortcuts" side="bottom">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShortcutsOpen(true)}
              aria-label="Shortcuts"
              className="hidden w-7 px-0 sm:inline-flex"
            >
              <Keyboard size={14} aria-hidden />
            </Button>
          </Tip>
          <span aria-hidden className="mx-1 hidden h-5 w-px bg-line sm:block" />
          <Tip label="Present full screen (P)" side="bottom">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPresentFrom(Math.max(index, 0))}
              disabled={total === 0}
              aria-label="Present"
              className="max-sm:w-7 max-sm:px-0"
            >
              <Play size={14} aria-hidden /> <span className="hidden sm:inline">Present</span>
            </Button>
          </Tip>
          <Tip label="Download as a PowerPoint file" side="bottom">
            <Button
              variant="secondary"
              size="sm"
              onClick={exportPptx}
              pending={exporting}
              disabled={total === 0}
              aria-label="PowerPoint"
            >
              <PresentationChart size={14} aria-hidden /> PPTX
            </Button>
          </Tip>
          <Button size="sm" onClick={exportPdf} pending={preparing} disabled={total === 0} aria-label="Save as PDF">
            <FilePdf size={14} aria-hidden /> <span className="sm:hidden">PDF</span>
            <span className="hidden sm:inline">Save as PDF</span>
          </Button>
        </div>
      </TopBar>

      {stale ? (
        <p
          role="alert"
          className="flex shrink-0 items-center gap-2 border-b border-line bg-danger-soft px-4 py-2 text-xs text-danger"
        >
          Changed in another tab; this tab no longer saves.
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="font-medium underline underline-offset-4"
          >
            Reload
          </button>
        </p>
      ) : null}

      {reportChanged ? (
        <div
          role="status"
          className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-line border-l-2 border-l-ink bg-surface px-4 py-2 text-xs text-ink-soft"
        >
          <span>
            Your report changed since these slides were made. Figures follow it already; the words don&apos;t.
          </span>
          <span className="flex items-center gap-3">
            <button type="button" onClick={askRebuild} className="font-medium text-ink underline underline-offset-4">
              Make them again
            </button>
            <button type="button" onClick={keepSlides} className="text-ink-muted underline underline-offset-4">
              Keep mine
            </button>
          </span>
        </div>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-[16rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        <SlideList
          slides={deck.slides}
          selectedId={selectedId}
          project={project}
          figures={figures}
          onSelect={setSelectedId}
          theme={deck.theme}
        />
        <main className="min-h-0 overflow-y-auto overscroll-contain">
          {selected ? (
            <div className="mx-auto grid max-w-4xl gap-6 px-4 py-5 sm:px-8 sm:py-8">
              <SlideView
                slide={selected}
                number={index + 1}
                total={total}
                project={project}
                figure={figures.get(selected.id)}
                theme={deck.theme}
                edit={{
                  // Clamped to what a saved deck allows, so a long paste can't make it fail to load.
                  onTitle: (title) =>
                    change((slides) => slideEdits.patch(slides, selected.id, { title: title.slice(0, 300) })),
                  onPoints: (points) =>
                    change((slides) =>
                      slideEdits.patch(slides, selected.id, {
                        points: points.slice(0, 40).map((point) => point.slice(0, 1000)),
                      }),
                    ),
                }}
                placeholders
                className="shadow-float"
              />
              <SlideForm
                key={selected.id}
                slide={selected}
                number={index + 1}
                total={total}
                onChange={(patch) => change((slides) => slideEdits.patch(slides, selected.id, patch))}
                onMove={(direction) => change((slides) => slideEdits.move(slides, selected.id, direction))}
                onAdd={add}
                onRemove={() => remove(selected.id)}
              />
            </div>
          ) : (
            <div className="mx-auto grid max-w-md justify-items-start gap-3 px-6 py-16 text-sm text-ink-soft">
              <h2 className="text-lg font-medium text-ink">No slides left</h2>
              <p>Add one to start from a blank slide, or make them again from the report.</p>
              <div className="flex gap-2">
                <Button size="sm" onClick={add}>
                  <Plus size={14} aria-hidden /> Add a slide
                </Button>
                <Button size="sm" variant="secondary" onClick={askRebuild}>
                  <ArrowsClockwise size={14} aria-hidden /> Make them again
                </Button>
              </div>
            </div>
          )}
        </main>
      </div>

      {presentFrom !== null ? (
        <SlidePresenter
          slides={deck.slides}
          theme={deck.theme}
          project={project}
          figures={figures}
          startIndex={presentFrom}
          onClose={(stoppedOn) => {
            setPresentFrom(null);
            const stopped = deck.slides[stoppedOn];
            if (stopped) setSelectedId(stopped.id);
          }}
        />
      ) : null}
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <RebuildDialog
        open={rebuildOpen}
        onOpenChange={setRebuildOpen}
        figures={reportFigures(doc)}
        onConfirm={(chosen) => {
          setRebuildOpen(false);
          rebuild(chosen);
        }}
      />
    </div>
  );
}

/** The slides in order, as thumbnails: a column beside the slide from lg up, a strip across the top below it. */
function SlideList({
  slides,
  selectedId,
  project,
  figures,
  onSelect,
  theme,
}: {
  slides: Slide[];
  selectedId: string | null;
  project: string;
  figures: ReadonlyMap<string, SlideFigure>;
  onSelect: (id: string) => void;
  theme?: SlideTheme;
}) {
  const list = useRef<HTMLOListElement>(null);
  // Keep the open slide in sight (after adding one, or moving it past the edge).
  useEffect(() => {
    const item = selectedId ? list.current?.querySelector(`[data-slide="${CSS.escape(selectedId)}"]`) : null;
    item?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selectedId, slides]);
  return (
    <nav aria-label="Slides" className="min-h-0 border-b border-line lg:border-r lg:border-b-0">
      <ol
        ref={list}
        className="flex gap-3 overflow-x-auto overscroll-contain p-3 lg:h-full lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:p-4"
      >
        {slides.map((slide, index) => {
          const current = slide.id === selectedId;
          return (
            <li key={slide.id} data-slide={slide.id} className="shrink-0 lg:shrink">
              <button
                type="button"
                onClick={() => onSelect(slide.id)}
                aria-current={current ? "true" : undefined}
                aria-label={`Slide ${index + 1}: ${slide.title || "Untitled"}`}
                className="group flex w-36 items-start gap-2 text-left lg:w-full"
              >
                <span
                  className={cn(
                    "w-5 shrink-0 pt-0.5 text-right font-mono text-[11px] text-ink-muted transition-colors",
                    current && "text-ink",
                  )}
                >
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block outline outline-1 outline-line transition-[outline-color,outline-width] duration-150 group-hover:outline-ink/40",
                      current && "outline-2 outline-ink group-hover:outline-ink",
                    )}
                  >
                    <SlideView
                      slide={slide}
                      number={index + 1}
                      total={slides.length}
                      project={project}
                      figure={figures.get(slide.id)}
                      theme={theme}
                    />
                  </span>
                  <span
                    className={cn(
                      "mt-1.5 block truncate text-xs text-ink-muted transition-colors",
                      current && "text-ink",
                    )}
                  >
                    {slide.title || "Untitled"}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((item, at) => item === b[at]);

/** The open slide's title and points, and the buttons that move, add and remove slides. */
function SlideForm({
  slide,
  number,
  total,
  onChange,
  onMove,
  onAdd,
  onRemove,
}: {
  slide: Slide;
  number: number;
  total: number;
  onChange: (patch: Partial<Pick<Slide, "title" | "points" | "notes">>) => void;
  onMove: (direction: -1 | 1) => void;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const ids = useFieldIds();
  // The box keeps what's typed (blank lines too, while writing); the slide gets the points from it.
  const [text, setText] = useState(() => pointsText(slide.points));
  // Typing on the slide changes the points too: show them here (the blank lines being typed here stay as they are).
  if (!sameList(pointsFromText(text), pointsFromText(pointsText(slide.points)))) setText(pointsText(slide.points));
  const figure = slide.layout === "figure" || slide.layout === "gantt";
  const pointsLabel = slide.layout === "points" ? "Points" : "Lines under the title";
  return (
    <section aria-label={`Slide ${number}`} className="grid gap-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="font-mono text-[11px] text-ink-muted">
          Slide {number} of {total}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <Tip label="Move up">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onMove(-1)}
              disabled={number === 1}
              aria-label="Move up"
              className="w-7 px-0"
            >
              <ArrowUp size={14} aria-hidden />
            </Button>
          </Tip>
          <Tip label="Move down">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onMove(1)}
              disabled={number === total}
              aria-label="Move down"
              className="w-7 px-0"
            >
              <ArrowDown size={14} aria-hidden />
            </Button>
          </Tip>
          <Button variant="ghost" size="sm" onClick={onAdd}>
            <Plus size={14} aria-hidden /> Add a slide
          </Button>
          <Button variant="ghost" size="sm" onClick={onRemove} className="hover:text-danger">
            <Trash size={14} aria-hidden /> Remove
          </Button>
        </div>
      </div>
      <Field label="Slide title" htmlFor={`sd-title-${slide.id}`}>
        <Input
          id={`sd-title-${slide.id}`}
          value={slide.title}
          maxLength={300}
          onChange={(event) => onChange({ title: event.target.value })}
        />
      </Field>
      {figure ? (
        <p className="border-l-2 border-line-strong pl-3 text-xs leading-relaxed text-ink-muted">
          The {slide.layout === "gantt" ? "chart" : "picture"} comes from your report: change it there and it changes
          here too.
        </p>
      ) : (
        <Field
          label={pointsLabel}
          htmlFor={ids("points")}
          hint={
            slide.layout === "points"
              ? "One point a line. Keep them short: you say the rest out loud."
              : "One line each."
          }
        >
          <Textarea
            id={ids("points")}
            value={text}
            rows={Math.min(12, Math.max(5, text.split("\n").length + 1))}
            onChange={(event) => {
              setText(event.target.value);
              onChange({ points: pointsFromText(event.target.value) });
            }}
          />
        </Field>
      )}
      <Field
        label="Speaker notes"
        htmlFor={ids("notes")}
        hint="Only for you: shown in Present mode (press N) and in PowerPoint's notes."
      >
        <Textarea
          id={ids("notes")}
          value={slide.notes ?? ""}
          rows={3}
          maxLength={5000}
          onChange={(event) => onChange({ notes: event.target.value })}
        />
      </Field>
    </section>
  );
}

/** Asks which of the report's figures the slides made again should show; all are on to begin with. */
function RebuildDialog({
  open,
  onOpenChange,
  figures,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  figures: ReportFigure[];
  onConfirm: (chosen: Set<string>) => void;
}) {
  // The ones switched off; reset on each opening (the content isn't mounted while closed).
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const groups = [...new Set(figures.map((figure) => figure.group))];
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) setOff(new Set());
        onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/25 backdrop-blur-[2px] animate-fade" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[min(92vw,460px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto border border-line-strong bg-surface p-6 shadow-float animate-fade">
          <Corners />
          <Dialog.Title className="text-lg font-medium tracking-[-0.01em]">Make the slides again</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-relaxed text-ink-soft">
            Your edits to the old slides go (you can undo right after). Pick the figures that get a slide.
          </Dialog.Description>
          <div className="mt-5 grid gap-5">
            {groups.map((group) => (
              <fieldset key={group}>
                <legend className="mb-2 font-mono text-[11px] text-ink-muted">{group}</legend>
                <ul className="grid gap-2">
                  {figures
                    .filter((figure) => figure.group === group)
                    .map((figure) => (
                      <li key={figure.id}>
                        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink-soft">
                          <input
                            type="checkbox"
                            checked={!off.has(figure.id)}
                            onChange={(event) =>
                              setOff((current) => {
                                const next = new Set(current);
                                if (event.target.checked) next.delete(figure.id);
                                else next.add(figure.id);
                                return next;
                              })
                            }
                            className="mt-0.5 size-3.5 shrink-0 cursor-pointer accent-ink"
                          />
                          <span className="min-w-0 break-words">{figure.title}</span>
                        </label>
                      </li>
                    ))}
                </ul>
              </fieldset>
            ))}
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Dialog.Close asChild>
              <Button variant="secondary">Cancel</Button>
            </Dialog.Close>
            <Button onClick={() => onConfirm(new Set(figures.filter((f) => !off.has(f.id)).map((f) => f.id)))}>
              Make them again
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** The keys, as a list: the editor's and Present mode's. */
function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const groups: { title: string; keys: { keys: string[]; does: string }[] }[] = [
    {
      title: "In the editor",
      keys: [
        { keys: ["↓", "→"], does: "Next slide" },
        { keys: ["↑", "←"], does: "Previous slide" },
        { keys: ["Home", "End"], does: "First or last slide" },
        { keys: ["Alt", "↑↓"], does: "Move the slide up or down" },
        { keys: ["P"], does: "Present full screen" },
        { keys: ["?"], does: "This list" },
      ],
    },
    {
      title: "Presenting",
      keys: [
        { keys: ["→", "Space"], does: "Next slide" },
        { keys: ["←", "Backspace"], does: "Previous slide" },
        { keys: ["Home", "End"], does: "First or last slide" },
        { keys: ["B"], does: "Black screen" },
        { keys: ["N"], does: "Speaker notes" },
        { keys: ["Esc"], does: "Stop presenting" },
      ],
    },
  ];
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/25 backdrop-blur-[2px] animate-fade" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[min(92vw,460px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto border border-line-strong bg-surface p-6 shadow-float animate-fade">
          <Corners />
          <Dialog.Title className="text-lg font-medium tracking-[-0.01em]">Keyboard shortcuts</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-relaxed text-ink-soft">
            They work when you aren&apos;t typing in a box.
          </Dialog.Description>
          <div className="mt-5 grid gap-5">
            {groups.map((group) => (
              <section key={group.title} aria-label={group.title}>
                <h3 className="mb-2 font-mono text-[11px] text-ink-muted">{group.title}</h3>
                <ul className="grid gap-2">
                  {group.keys.map((row) => (
                    <li key={row.does} className="flex items-center justify-between gap-4 text-sm text-ink-soft">
                      <span>{row.does}</span>
                      <span className="flex shrink-0 items-center gap-1">
                        {row.keys.map((key) => (
                          <Kbd key={key}>{key}</Kbd>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <div className="mt-6 flex justify-end">
            <Dialog.Close asChild>
              <Button variant="secondary">Close</Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Saving, in the top bar; below md only the icon. */
function SaveStatus({ state }: { state: SaveState }) {
  return (
    <p role="status" className="flex min-w-0 items-center gap-1.5 text-xs text-ink-muted">
      {state === "saving" ? (
        <>
          <Spinner className="size-3" /> <span className="hidden md:inline">Saving…</span>
        </>
      ) : state === "error" ? (
        <span className="truncate text-danger">Couldn&apos;t save in this browser</span>
      ) : state === "saved" ? (
        <>
          <CheckCircle size={13} aria-hidden className="shrink-0" />{" "}
          <span className="sr-only truncate md:not-sr-only">Saved in this browser</span>
        </>
      ) : (
        <span className="hidden truncate md:inline">Saves in this browser as you edit</span>
      )}
    </p>
  );
}

/** The slides' top bar: home and the page's name, as the writer's (editor.tsx), then the page's own buttons. */
function TopBar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="flex h-12 shrink-0 items-stretch border-b border-line bg-paper">
      <div className="flex shrink-0 items-center gap-1.5 pl-3 sm:gap-2.5 sm:pl-4">
        <Tip label="Back to Hernehoraa" side="bottom">
          <Link
            href={"/" as Route}
            aria-label="Hernehoraa, home"
            className="inline-flex shrink-0 items-center text-ink"
          >
            <LogoMark className="h-4" />
          </Link>
        </Tip>
        <span aria-hidden className="hidden h-5 w-px shrink-0 bg-line sm:block" />
        <h1 className="sr-only text-sm font-medium whitespace-nowrap text-ink lg:not-sr-only">Defense slides</h1>
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-1.5 px-3 sm:gap-3 sm:px-4">{children}</div>
    </header>
  );
}

/** No report draft in this browser: the slides come from it, so the way there. */
function NoReport() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TopBar />
      <div className="flex flex-1 items-center justify-center overflow-y-auto px-5 py-10">
        <div className="relative grid max-w-lg gap-4 border border-line bg-surface p-6 sm:p-8">
          <Corners />
          <p className="font-mono text-[11px] text-ink-muted">Defense slides</p>
          <h2 className="text-xl font-medium tracking-[-0.01em] text-ink">
            Slides come from the report <span className="text-ink-muted">(no report, no slides)</span>
          </h2>
          <p className="text-sm leading-relaxed text-ink-soft">
            Write your final report first. The slides are made from it: the problem, the objectives, the methodology,
            your diagrams and Gantt chart, the results and the conclusion. A proposal doesn&apos;t get a defense deck.
          </p>
          <div>
            <ButtonLink href={writerHref(undefined, "report") as Route} size="sm">
              Write the report
            </ButtonLink>
          </div>
        </div>
      </div>
    </div>
  );
}
