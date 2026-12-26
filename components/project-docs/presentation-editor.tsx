"use client";

import { FilePlus, MagicWand, Sparkle } from "@phosphor-icons/react";
import type { Route } from "next";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Button, ButtonLink } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import { mimeOf, type StoredImage } from "@/lib/project-docs/images";
import { newId } from "@/lib/project-docs/model";
import {
  imageOf,
  newPresentation,
  type Presentation,
  presentationImageIds,
  presentationName,
  type Slide,
  slideEdits,
  slidesFileName,
  type SlideTheme,
} from "@/lib/project-docs/slides";
import { blankStructure, structureSlides } from "@/lib/project-docs/slides-prompt";
import { cn } from "@/lib/utils";
import {
  deletePresentation,
  imageFromFile,
  imagesInDrafts,
  listPresentations,
  loadImagesById,
  loadPresentation,
  pruneImages,
  putImage,
  type SavedPresentation,
  savePresentation,
} from "@/lib/project-docs/storage";
import type { SlideFigure } from "./slide-view";
import { DeckLoading, DeckTopBar, DeckWorkspace, download, useDeckSaving } from "./deck-workspace";
import { PresentationHome } from "./presentation-home";
import { PresentationMenu } from "./presentation-menu";
import { PresentationStart } from "./presentation-start";
import { ToolFrame } from "./tool-frame";
import { SlidesAgentChat } from "./slides-agent-chat";
import { SlidesWriteAi } from "./slides-write-ai";

/*
 * The Slides tool: presentations of the student's own, for any class, not
 * built from a report. /tools/slides lists them (presentation-home.tsx), or
 * starts the first one; ?deck=<id> opens one. Each starts from a structure or
 * the student's own AI's reply (presentation-start.tsx), is edited in the
 * shared slides editor (deck-workspace.tsx), and saves in this browser apart
 * from the defense slides.
 */

const heading = "Slides";

export function PresentationEditor() {
  // Reading the link's query (useSearchParams) suspends while the page is prerendered.
  return (
    <Suspense fallback={<DeckLoading heading={heading} />}>
      <Editor />
    </Suspense>
  );
}

/** What a new presentation's toast says, by where its slides came from. */
const readyText = (from: "structure" | "reply", count: number) =>
  from === "reply"
    ? `${count} slides from your AI's reply. Pick a style under Theme.`
    : "Type on each slide, or in the boxes under it.";

function Editor() {
  // The agent's chat is a demo (no AI is called): on in development, and with ?agent=demo, as in the writer.
  const query = useSearchParams();
  const router = useRouter();
  const [demoAgent] = useState(() => process.env.NODE_ENV !== "production" || query.get("agent") === "demo");
  const deckId = query.get("deck");
  const keepDemo = query.get("agent") === "demo";

  /** The link to the list (no id) or to a presentation, keeping ?agent=demo so the demo stays on. */
  const hrefFor = useCallback(
    (id?: string, chat = false) => {
      const params = new URLSearchParams();
      if (id) params.set("deck", id);
      if (chat) params.set("chat", "1");
      if (keepDemo) params.set("agent", "demo");
      const search = params.toString();
      return `/tools/slides${search ? `?${search}` : ""}` as Route;
    },
    [keepDemo],
  );

  /** Saves a new presentation of these slides and opens it (with the agent's chat open, for `chat`). */
  async function create(slides: Slide[], said: string | null, chat = false) {
    const made = newPresentation(slides);
    try {
      await savePresentation(made);
    } catch (error) {
      console.error(error);
      toast.error("This browser blocked saving your slides (private window?).");
      return;
    }
    router.push(hrefFor(made.id, chat));
    if (said) toast.success("Your slides are ready", { description: said });
  }

  const onStart = (slides: Slide[], from: "structure" | "reply") => create(slides, readyText(from, slides.length));
  // The agent writes into a blank presentation of its own.
  const onChat = demoAgent ? () => create(structureSlides(blankStructure), null, true) : undefined;

  if (deckId) {
    return (
      <DeckEditor
        key={deckId}
        id={deckId}
        demoAgent={demoAgent}
        chat={query.get("chat") === "1"}
        hrefFor={hrefFor}
        onStart={onStart}
        onChat={onChat}
      />
    );
  }
  return <Home hrefFor={hrefFor} onStart={onStart} onChat={onChat} />;
}

/** /tools/slides: the student's presentations, or the start screen when there are none yet (or for a new one). */
function Home({
  hrefFor,
  onStart,
  onChat,
}: {
  hrefFor: (id?: string) => Route;
  onStart: (slides: Slide[], from: "structure" | "reply") => void;
  onChat?: () => void;
}) {
  const [presentations, setPresentations] = useState<SavedPresentation[] | null>(null);
  const [starting, setStarting] = useState(false);

  // Each time the page shows (Next keeps it mounted, hidden, after leaving): a presentation may have changed since.
  useEffect(() => {
    let live = true;
    listPresentations()
      .then((saved) => {
        if (live) setPresentations(saved);
        // A picture taken off a presentation (or left by a deleted one) goes; the writer's drafts' pictures stay.
        return imagesInDrafts().then((keep) => keep && pruneImages(keep));
      })
      .catch((error) => {
        console.error(error);
        toast.error("This browser blocked saving your slides (private window?).");
        if (live) setPresentations([]);
      });
    return () => {
      live = false;
    };
  }, []);

  /** Deletes a presentation from this browser; the toast's Undo saves it back. */
  async function remove(presentation: SavedPresentation) {
    try {
      await deletePresentation(presentation.id);
    } catch (error) {
      console.error(error);
      toast.error("Couldn't delete it from this browser.");
      return;
    }
    setPresentations((current) => current?.filter((item) => item.id !== presentation.id) ?? current);
    toast(`Deleted “${presentationName(presentation.slides) || "Untitled presentation"}”`, {
      action: {
        label: "Undo",
        onClick: () => {
          savePresentation(presentation)
            .then(() =>
              setPresentations((current) =>
                current && !current.some((item) => item.id === presentation.id)
                  ? [...current, presentation].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
                  : current,
              ),
            )
            .catch((error) => {
              console.error(error);
              toast.error("Couldn't bring it back.");
            });
        },
      },
    });
  }

  if (!presentations) return <DeckLoading heading={heading} />;
  if (presentations.length === 0 || starting) {
    return (
      <ToolFrame>
        <div className="flex min-h-0 flex-1 flex-col">
          <DeckTopBar heading={heading} />
          <PresentationStart
            current={[]}
            onStart={onStart}
            onCancel={presentations.length > 0 ? () => setStarting(false) : undefined}
            onChat={onChat}
          />
        </div>
      </ToolFrame>
    );
  }
  return (
    <ToolFrame>
      <div className="flex min-h-0 flex-1 flex-col">
        <DeckTopBar heading={heading} />
        <PresentationHome
          presentations={presentations}
          hrefFor={hrefFor}
          onNew={() => setStarting(true)}
          onDelete={remove}
        />
      </div>
    </ToolFrame>
  );
}

/** One presentation, open in the editor. */
function DeckEditor({
  id,
  demoAgent,
  chat,
  hrefFor,
  onStart,
  onChat,
}: {
  id: string;
  demoAgent: boolean;
  /** Opened with the agent's chat open (?chat=1: the agent was picked on the start screen). */
  chat: boolean;
  hrefFor: (id?: string) => Route;
  onStart: (slides: Slide[], from: "structure" | "reply") => void;
  onChat?: () => void;
}) {
  const router = useRouter();
  const [chatOpen, setChatOpen] = useState(chat);
  // Once opened, the chat stays on the page (hidden when closed), so its conversation and Undo stay too.
  const [chatShown, setChatShown] = useState(chat);
  // Write with AI (copy a prompt, paste the reply) beside the slides, in the agent's place; it too keeps what it holds.
  const [aiOpen, setAiOpen] = useState(false);
  const [aiShown, setAiShown] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const saving = useDeckSaving<Presentation>(`hernehoraa-slides-presentation:${id}`, savePresentation);
  const { deck, edit, show } = saving;

  // New: the start screen over the slides. Starting there makes another presentation; this one stays.
  const [starting, setStarting] = useState(false);

  // The chat was opened by the link: drop ?chat=1, so a reload doesn't open it again.
  useEffect(() => {
    if (chat) router.replace(hrefFor(id));
  }, [chat, hrefFor, id, router]);

  // Each time the page shows (Next keeps it mounted, hidden, after leaving): another tab may have changed it.
  useEffect(() => {
    let live = true;
    loadPresentation(id)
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
  }, [id, show]);

  const onSlides = useCallback(
    (change: (slides: Slide[]) => Slide[]) => edit((current) => ({ ...current, slides: change(current.slides) })),
    [edit],
  );
  const onTheme = (theme: SlideTheme) => edit((current) => ({ ...current, theme }));

  // The pictures the slides show: read from this browser's storage whenever the slides name different ones, each
  // with a blob URL that is let go of when the pictures change (and when the page goes).
  const imageIds = useMemo(() => (deck ? presentationImageIds(deck) : []), [deck]);
  const wantedKey = imageIds.join(" ");
  const [pictures, setPictures] = useState<ReadonlyMap<string, { image: StoredImage; url: string }>>(new Map());
  const shownUrls = useRef<string[]>([]);
  useEffect(() => {
    let live = true;
    loadImagesById(wantedKey ? wantedKey.split(" ") : [])
      .then((found) => {
        if (!live) return;
        const next = new Map<string, { image: StoredImage; url: string }>();
        for (const [id, image] of found) {
          const url = URL.createObjectURL(new Blob([new Uint8Array(image.data)], { type: mimeOf(image.type) }));
          next.set(id, { image, url });
        }
        shownUrls.current.forEach((url) => URL.revokeObjectURL(url));
        shownUrls.current = [...next.values()].map((picture) => picture.url);
        setPictures(next);
      })
      .catch((error) => {
        console.error(error);
        toast.error("Couldn't read the pictures from this browser.");
      });
    return () => {
      live = false;
    };
  }, [wantedKey]);
  useEffect(() => () => shownUrls.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const figures = useMemo(() => {
    const shown = new Map<string, SlideFigure>();
    for (const slide of deck?.slides ?? []) {
      const picture = slide.image?.id ? pictures.get(slide.image.id) : undefined;
      if (picture)
        shown.set(slide.id, {
          kind: "image",
          url: picture.url,
          width: picture.image.width,
          height: picture.image.height,
        });
    }
    return shown;
  }, [deck, pictures]);

  /** Stores the picked picture and points the slide at it, keeping what the student said it shows. */
  async function onImage(slideId: string, file: File, extra?: { credit?: string; source?: string; alt?: string }) {
    const image = await imageFromFile(file, newId());
    await putImage(image);
    // One edit sets the picture and its credit together. A picture of the student's own (no `extra`) clears the credit
    // of the one it replaces: it isn't that work any more.
    onSlides((all) => {
      const slide = all.find((each) => each.id === slideId);
      if (!slide) return all;
      const { alt } = imageOf(slide);
      // Through the slide's patch, which clamps: what Openverse sends (a long title, an odd link) must never make the
      // saved presentation fail to read back.
      return slideEdits.patch(all, slideId, {
        image: {
          id: image.id,
          alt: alt.trim() ? alt : (extra?.alt ?? alt),
          ...(extra?.credit ? { credit: extra.credit } : {}),
          ...(extra?.source ? { source: extra.source } : {}),
        },
      });
    });
  }

  async function exportPptx() {
    if (!deck) return;
    setExporting(true);
    try {
      const { deckPptxBlob } = await import("@/lib/project-docs/slides-pptx");
      const name = presentationName(deck.slides);
      const { blob } = await deckPptxBlob(deck, {
        images: await loadImagesById(imageIds),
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
      <ToolFrame>
        <div className="flex min-h-0 flex-1 flex-col">
          <DeckTopBar heading={heading} />
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
            <p className="text-sm text-ink-soft">This presentation isn&rsquo;t in this browser.</p>
            <ButtonLink href={hrefFor()} variant="secondary" size="sm">
              Your presentations
            </ButtonLink>
          </div>
        </div>
      </ToolFrame>
    );
  }
  if (starting) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <DeckTopBar heading={heading} />
        <PresentationStart
          current={deck.slides}
          onStart={onStart}
          onCancel={() => setStarting(false)}
          onChat={onChat}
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
      figures={figures}
      onImage={onImage}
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
        chatShown || aiShown
          ? {
              open: chatOpen || aiOpen,
              panel: (
                <>
                  {chatShown ? (
                    <SlidesAgentChat
                      slides={deck.slides}
                      onSlides={onSlides}
                      onSelect={setSelectedId}
                      onClose={() => setChatOpen(false)}
                      className={cn("flex-1", !chatOpen && "hidden")}
                    />
                  ) : null}
                  {aiShown ? (
                    <SlidesWriteAi
                      slides={deck.slides}
                      selectedId={selectedId}
                      onSlides={onSlides}
                      onSelect={setSelectedId}
                      onClose={() => setAiOpen(false)}
                      className={cn("flex-1", !aiOpen && "hidden")}
                    />
                  ) : null}
                </>
              ),
            }
          : undefined
      }
      actions={
        <>
          <PresentationMenu current={{ ...deck, id }} hrefFor={hrefFor} onNew={() => setStarting(true)} />
          {demoAgent ? (
            <Tip label="Chat with the agent (a demo)" side="bottom">
              <Button
                variant={chatOpen ? "secondary" : "ghost"}
                size="sm"
                onClick={() => {
                  setChatShown(true);
                  setAiOpen(false);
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
          <Tip label="Have your own AI write the slides: copy a prompt, paste its reply" side="bottom">
            <Button
              variant={aiOpen ? "secondary" : "ghost"}
              size="sm"
              onClick={() => {
                setAiShown(true);
                setChatOpen(false);
                setAiOpen((open) => !open);
              }}
              aria-label="Write with AI"
              aria-pressed={aiOpen}
              className="max-md:w-7 max-md:px-0"
            >
              <MagicWand size={14} aria-hidden /> <span className="hidden md:inline">Write with AI</span>
            </Button>
          </Tip>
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
