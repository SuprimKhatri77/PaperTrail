"use client";

import { FilePlus } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import {
  newPresentation,
  type Presentation,
  presentationName,
  type Slide,
  slidesFileName,
  type SlideTheme,
} from "@/lib/project-docs/slides";
import { loadPresentation, savePresentation } from "@/lib/project-docs/storage";
import { DeckLoading, DeckWorkspace, download, useDeckSaving } from "./deck-workspace";

/*
 * The Slides tool: a presentation of the student's own, for any class, not
 * built from a report. It opens as a title slide, a slide of points and a
 * closing one, edited in the shared slides editor (deck-workspace.tsx), and
 * saves in this browser apart from the defense slides.
 */

const heading = "Slides";
const noFigures = new Map();

export function PresentationEditor() {
  const [loaded, setLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const saving = useDeckSaving<Presentation>("hernehoraa-slides-presentation", savePresentation);
  const { deck, edit, show, showAndSave } = saving;

  // Each time the page shows (Next keeps it mounted, hidden, after leaving): another tab may have changed it.
  useEffect(() => {
    let live = true;
    loadPresentation()
      .then((saved) => {
        if (!live) return;
        const opened = saved ?? newPresentation();
        if (saved) show(saved);
        else showAndSave(opened);
        setSelectedId((current) =>
          opened.slides.some((slide) => slide.id === current) ? current : (opened.slides[0]?.id ?? null),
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
  }, [show, showAndSave]);

  const onSlides = useCallback(
    (change: (slides: Slide[]) => Slide[]) => edit((current) => ({ ...current, slides: change(current.slides) })),
    [edit],
  );
  const onTheme = (theme: SlideTheme) => edit((current) => ({ ...current, theme }));

  /** Starts again from a fresh presentation, keeping the theme; the toast can bring the old one back. */
  function startOver() {
    if (!deck) return;
    const previous = deck;
    const previousSelected = selectedId;
    const fresh = { ...newPresentation(), theme: deck.theme };
    edit(() => fresh);
    setSelectedId(fresh.slides[0]?.id ?? null);
    toast("Started a new presentation", {
      description: "The old one is gone from this browser unless you undo.",
      action: {
        label: "Undo",
        onClick: () => {
          edit(() => previous);
          setSelectedId(previousSelected);
        },
      },
    });
  }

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
  if (!deck) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 text-center text-sm text-ink-soft">
        This browser won&apos;t let the page keep your slides. Try a normal (not private) window.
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
          <Button variant="ghost" size="sm" onClick={startOver} aria-label="New" className="max-md:w-7 max-md:px-0">
            <FilePlus size={14} aria-hidden /> <span className="hidden md:inline">New</span>
          </Button>
        </Tip>
      }
    />
  );
}
