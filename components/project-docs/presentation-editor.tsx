"use client";

import { FilePlus, Sparkle } from "@phosphor-icons/react";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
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
import { blankStructure, structureSlides } from "@/lib/project-docs/slides-prompt";
import { loadPresentation, savePresentation } from "@/lib/project-docs/storage";
import { DeckLoading, DeckTopBar, DeckWorkspace, download, useDeckSaving } from "./deck-workspace";
import { PresentationStart } from "./presentation-start";
import { SlidesAgentChat } from "./slides-agent-chat";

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
  // Reading the link's query (useSearchParams) suspends while the page is prerendered.
  return (
    <Suspense fallback={<DeckLoading heading={heading} />}>
      <Editor />
    </Suspense>
  );
}

function Editor() {
  // The agent's chat is a demo (no AI is called): on in development, and with ?agent=demo, as in the writer.
  const query = useSearchParams();
  const [demoAgent] = useState(() => process.env.NODE_ENV !== "production" || query.get("agent") === "demo");
  const [chatOpen, setChatOpen] = useState(false);
  // Once opened, the chat stays on the page (hidden when closed), so its conversation and Undo stay too.
  const [chatShown, setChatShown] = useState(false);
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

  /** Opens the agent beside the slides; on a first visit, onto a blank presentation for it to write into. */
  function openChat() {
    if (!deck) {
      const slides = structureSlides(blankStructure);
      showAndSave({ version: 1, slides, updatedAt: new Date().toISOString() });
      setSelectedId(slides[0]?.id ?? null);
    }
    setStarting(false);
    setChatOpen(true);
    setChatShown(true);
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
          onChat={demoAgent ? openChat : undefined}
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
      aside={
        chatShown
          ? {
              open: chatOpen,
              panel: (
                <SlidesAgentChat
                  slides={deck.slides}
                  onSlides={onSlides}
                  onSelect={setSelectedId}
                  onClose={() => setChatOpen(false)}
                  className="flex-1"
                />
              ),
            }
          : undefined
      }
      actions={
        <>
          {demoAgent ? (
            <Tip label="Chat with the agent (a demo)" side="bottom">
              <Button
                variant={chatOpen ? "secondary" : "ghost"}
                size="sm"
                onClick={() => {
                  setChatShown(true);
                  setChatOpen((open) => !open);
                }}
                aria-label="Agent"
                aria-pressed={chatOpen}
                className="max-md:w-7 max-md:px-0"
              >
                <Sparkle size={14} aria-hidden /> <span className="hidden md:inline">Agent</span>
              </Button>
            </Tip>
          ) : null}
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
        </>
      }
    />
  );
}
