"use client";

import { ArrowLeft, ArrowsClockwise } from "@phosphor-icons/react";
import type { Route } from "next";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dialog } from "radix-ui";
import { toast } from "sonner";

import { Corners } from "@/components/landing/frame";
import { Button, ButtonLink } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import { drawingOf, svgDataUrl } from "@/lib/project-docs/canvas";
import { mimeOf, type StoredImage } from "@/lib/project-docs/images";
import { plainText } from "@/lib/project-docs/markup";
import type { ProjectDoc, Section } from "@/lib/project-docs/model";
import {
  type Deck,
  deckFileName,
  figureOfSlide,
  type ReportFigure,
  reportFigures,
  type Slide,
  slidesFromReport,
  type SlideTheme,
} from "@/lib/project-docs/slides";
import { loadDeck, loadDraft, loadImages, newestDraft, saveDeck } from "@/lib/project-docs/storage";
import { writerHref } from "@/lib/project-docs/universities";
import { drawUseCases } from "@/lib/project-docs/use-case";
import { DeckLoading, DeckTopBar, DeckWorkspace, download, useDeckSaving } from "./deck-workspace";
import type { SlideFigure } from "./slide-view";
import { ToolFrame } from "./tool-frame";

/*
 * The defense slides: a deck built from the report draft saved in this
 * browser (lib/project-docs/slides.ts), edited in the shared slides editor
 * (deck-workspace.tsx). The deck saves itself next to the drafts (IndexedDB);
 * it downloads as PowerPoint or prints to PDF. Figures come from the report as
 * it is now, so a diagram redrawn there shows here too.
 */

const heading = "Defense slides";

/** A stored image plus the object URL the slides show it with. */
type LoadedImage = StoredImage & { url: string };

function withUrl(image: StoredImage): LoadedImage {
  const blob = new Blob([image.data as Uint8Array<ArrayBuffer>], { type: mimeOf(image.type) });
  return { ...image, url: URL.createObjectURL(blob) };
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
  const [images, setImages] = useState(new Map<string, LoadedImage>());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  // The dialog that asks which figures the new slides get.
  const [rebuildOpen, setRebuildOpen] = useState(false);
  // The report the slides are made from (?report=<id>, else the last edited report), set as they load.
  const [reportId, setReportId] = useState<string | null>(null);
  const reportIdNow = useRef<string | null>(null);
  // Its own channel, so a slides save doesn't make the writer stale and a report save doesn't make the slides so.
  // One for every report's slides: two tabs on two reports' slides each think the other changed theirs.
  const saving = useDeckSaving<Deck>("papertrail-project-docs-slides", (deck) => {
    const id = reportIdNow.current;
    return id ? saveDeck(id, deck) : Promise.reject(new Error("No report is open"));
  });
  const { deck, edit, show, showAndSave } = saving;

  // Each time the page shows (Next keeps it mounted, hidden, after leaving): the report may have changed meanwhile.
  useEffect(() => {
    let live = true;
    (async () => {
      const asked = new URLSearchParams(window.location.search).get("report");
      const found = asked
        ? await loadDraft(asked).then((doc) => (doc ? { id: asked, doc } : null))
        : await newestDraft("report");
      const id = found && found.doc.kind === "report" ? found.id : null;
      const report = id ? found!.doc : null;
      const [stored, saved] = await Promise.all([loadImages(), id ? loadDeck(id) : Promise.resolve(null)]);
      if (!live) return;
      reportIdNow.current = id;
      setReportId(id);
      setImages(new Map([...stored].map(([id, image]) => [id, withUrl(image)])));
      setDoc(report);
      const opened = saved ?? (report ? slidesFromReport(report) : null);
      // A deck just made is saved straight away, so it's what the next visit compares the report with.
      if (!saved && opened) showAndSave(opened);
      else show(opened);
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
  }, [show, showAndSave]);

  // Object URLs of the images, let go when they're replaced and on leaving.
  useEffect(() => {
    return () => {
      for (const image of images.values()) URL.revokeObjectURL(image.url);
    };
  }, [images]);

  const pictures = useMemo(() => (doc ? picturesOf(doc, images) : new Map<string, SlideFigure>()), [doc, images]);
  const figures = useMemo(
    () => (deck && doc ? figuresOf(deck, doc, pictures) : new Map<string, SlideFigure>()),
    [deck, doc, pictures],
  );

  const onSlides = useCallback(
    (change: (slides: Slide[]) => Slide[]) => edit((current) => ({ ...current, slides: change(current.slides) })),
    [edit],
  );
  const onTheme = (theme: SlideTheme) => edit((current) => ({ ...current, theme }));

  /** Asks which figures to include; a report with none has nothing to ask. */
  function askRebuild() {
    if (!doc) return;
    if (reportFigures(doc).length === 0) rebuild();
    else setRebuildOpen(true);
  }

  function rebuild(chosen?: ReadonlySet<string>) {
    if (!doc || !deck) return;
    const previous = deck;
    const previousSelected = selectedId;
    const next = { ...slidesFromReport(doc, { figures: chosen }), theme: deck.theme };
    edit(() => next);
    setSelectedId(next.slides[0]?.id ?? null);
    toast("Slides made again from the report", {
      description: "Your edits to the old slides went with them.",
      action: {
        label: "Undo",
        onClick: () => {
          edit(() => previous);
          setSelectedId(previousSelected);
        },
      },
    });
  }

  /** Keeps the slides as they are, and stops saying the report changed (until it changes again). */
  function keepSlides() {
    if (!doc) return;
    const builtFrom = doc.updatedAt;
    edit((current) => ({ ...current, builtFrom }));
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
      const project = plainText(doc.details.title).trim();
      const { blob, failed } = await deckPptxBlob(deck, {
        label: project,
        title: project || "Project defense",
        author: doc.details.students
          .map((student) => student.name.trim())
          .filter(Boolean)
          .join(", "),
        defaultKicker: "Project defense",
        report: { doc, images: drawn.images },
      });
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

  if (!loaded) return <DeckLoading heading={heading} />;
  if (!doc || !deck) return <NoReport />;

  const reportChanged = deck.builtFrom !== doc.updatedAt;

  return (
    <>
      <DeckWorkspace
        heading={heading}
        slides={deck.slides}
        theme={deck.theme}
        label={plainText(doc.details.title).trim()}
        defaultKicker="Project defense"
        figures={figures}
        saveState={saving.saveState}
        stale={saving.stale}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onSlides={onSlides}
        onTheme={onTheme}
        onPptx={exportPptx}
        exporting={exporting}
        figureNote="The picture comes from your report: change it there and it changes here too."
        emptyText="Add one to start from a blank slide, or make them again from the report."
        emptyActions={
          <Button size="sm" variant="secondary" onClick={askRebuild}>
            <ArrowsClockwise size={14} aria-hidden /> Make them again
          </Button>
        }
        back={
          <ButtonLink
            href={
              (reportId
                ? `/tools/project-docs?draft=${encodeURIComponent(reportId)}`
                : writerHref(undefined, "report")) as Route
            }
            // A query: not prefetched (see writerHref).
            prefetch={false}
            variant="ghost"
            size="sm"
            aria-label="Back to the report"
            className="max-sm:w-7 max-sm:px-0"
          >
            <ArrowLeft size={14} aria-hidden /> <span className="hidden sm:inline">Report</span>
          </ButtonLink>
        }
        actions={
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
        }
        banner={
          reportChanged ? (
            <div
              role="status"
              className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-line border-l-2 border-l-ink bg-surface px-4 py-2 text-xs text-ink-soft"
            >
              <span>
                Your report changed since these slides were made. Figures follow it already; the words don&apos;t.
              </span>
              <span className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={askRebuild}
                  className="font-medium text-ink underline underline-offset-4"
                >
                  Make them again
                </button>
                <button type="button" onClick={keepSlides} className="text-ink-muted underline underline-offset-4">
                  Keep mine
                </button>
              </span>
            </div>
          ) : null
        }
      />
      <RebuildDialog
        open={rebuildOpen}
        onOpenChange={setRebuildOpen}
        figures={reportFigures(doc)}
        onConfirm={(chosen) => {
          setRebuildOpen(false);
          rebuild(chosen);
        }}
      />
    </>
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

/** No report draft in this browser: the slides come from it, so the way there. */
function NoReport() {
  return (
    <ToolFrame>
      <div className="flex min-h-0 flex-1 flex-col">
        <DeckTopBar heading={heading} />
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
              <ButtonLink href={writerHref(undefined, "report") as Route} prefetch={false} size="sm">
                Write the report
              </ButtonLink>
            </div>
          </div>
        </div>
      </div>
    </ToolFrame>
  );
}
