"use client";

import { FilePlus } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import {
  type Presentation,
  presentationName,
  type Slide,
  slidesFileName,
  type SlideTheme,
} from "@/lib/project-docs/slides";
import { loadPresentation, savePresentation } from "@/lib/project-docs/storage";
import { DeckLoading, DeckTopBar, DeckWorkspace, download, useDeckSaving } from "./deck-workspace";
import { PresentationStart } from "./presentation-start";

/*
 * The Slides tool: a presentation of the student's own, for any class, not
 * built from a report. It starts from a structure or the student's own AI's
 * reply (presentation-start.tsx), is edited in the shared slides editor
 * (deck-workspace.tsx), and saves in this browser apart from the defense
 * slides.
 */

const heading = "Slides";
const noFigures = new Map();

export function PresentationEditor() {
  const [loaded, setLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const saving = useDeckSaving<Presentation>("hernehoraa-slides-presentation", savePresentation);
  const { deck, edit, show, showAndSave } = saving;

  // The start screen, over the slides (New), or instead of them (a first visit: nothing saved yet).
  const [starting, setStarting] = useState(false);

  // Each time the page shows (Next keeps it mounted, hidden, after leaving): another tab may have changed it.
  useEffect(() => {
    let live = true;
    loadPresentation()
      .then((saved) => {
        if (!live) return;
        show(saved);
        setSelectedId((current) =>
          saved?.slides.some((slide) => slide.id === current) ? current : (saved?.slides[0]?.id ?? null),
        );
      })
      .catch((error) => {
        console.error(error);
        toast.error("This browser blocked saving your slides (private window?).");
      })
      .finally(() => live && setLoaded(true));
    return () => {
      live = false;
    };
  }, [show]);

  /** The deck becomes these slides, keeping its style; a deck replaced can come back from the toast. */
  function start(slides: Slide[], from: "structure" | "reply") {
    setStarting(false);
    setSelectedId(slides[0]?.id ?? null);
    const said =
      from === "reply"
        ? `${slides.length} slides from your AI's reply. Pick a style under Theme.`
        : "Type on each slide, or in the boxes under it.";
    if (!deck) {
      showAndSave({ version: 1, slides, updatedAt: new Date().toISOString() });
      toast.success("Your slides are ready", { description: said });
      return;
    }
    const previous = deck;
    const previousSelected = selectedId;
    edit((current) => ({ ...current, slides }));
    toast("Started a new presentation", {
      description: `${said} The old one is gone from this browser unless you undo.`,
      action: {
        label: "Undo",
        onClick: () => {
          edit(() => previous);
          setSelectedId(previousSelected);
        },
      },
    });
  }

  const onSlides = useCallback(
    (change: (slides: Slide[]) => Slide[]) => edit((current) => ({ ...current, slides: change(current.slides) })),
    [edit],
  );
  const onTheme = (theme: SlideTheme) => edit((current) => ({ ...current, theme }));

  async function exportPptx() {
    if (!deck) return;
    setExporting(true);
    try {
      const { deckPptxBlob } = await import("@/lib/project-docs/slides-pptx");
      const name = presentationName(deck.slides);
      const { blob } = await deckPptxBlob(deck, {
        label: name,
        title: name || "Presentation",
        author: deck.slides.find((slide) => slide.layout === "title")?.by?.join(", ") ?? "",
        defaultKicker: "",
      });
      download(blob, slidesFileName(name, "pptx", "presentation"));
      toast.success("PowerPoint file downloaded", {
        description: "Opens in PowerPoint, Google Slides and Keynote.",
      });
    } catch (error) {
      console.error(error);
      toast.error("Couldn't make the PowerPoint file.");
    } finally {
      setExporting(false);
    }
  }

  if (!loaded) return <DeckLoading heading={heading} />;
  if (!deck || starting) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <DeckTopBar heading={heading} />
        <PresentationStart
          current={deck?.slides ?? []}
          onStart={start}
          onCancel={deck ? () => setStarting(false) : undefined}
        />
      </div>
    );
  }

  return (
    <DeckWorkspace
      heading={heading}
      slides={deck.slides}
      theme={deck.theme}
      label={presentationName(deck.slides)}
      defaultKicker=""
      figures={noFigures}
      saveState={saving.saveState}
      stale={saving.stale}
      selectedId={selectedId}
      onSelect={setSelectedId}
      onSlides={onSlides}
      onTheme={onTheme}
      onPptx={exportPptx}
      exporting={exporting}
      emptyText="Add a slide to start again."
      actions={
        <Tip label="Start a new presentation" side="bottom">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setStarting(true)}
            aria-label="New"
            className="max-md:w-7 max-md:px-0"
          >
            <FilePlus size={14} aria-hidden /> <span className="hidden md:inline">New</span>
          </Button>
        </Tip>
      }
    />
  );
}
