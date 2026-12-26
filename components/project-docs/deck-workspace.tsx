"use client";

import {
  ArrowDown,
  ArrowUp,
  CaretDown,
  CheckCircle,
  Copy,
  FilePdf,
  Image as ImageIcon,
  Keyboard,
  Play,
  Plus,
  PresentationChart,
  Trash,
} from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Dialog, DropdownMenu } from "radix-ui";
import { toast } from "sonner";

import { Corners } from "@/components/landing/frame";
import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Tip } from "@/components/ui/tooltip";
import { newId } from "@/lib/project-docs/model";
import { creditOf, type OpenversePicture, pictureFile } from "@/lib/project-docs/openverse";
import {
  columnsOf,
  defaultTheme,
  hasPicture,
  imageOf,
  layoutNames,
  newSlide,
  pointsFromText,
  pointsText,
  type PointStyle,
  pointStyleLayouts,
  pointStyleNames,
  pointStyleOf,
  pointStyles,
  slideLimits,
  type Slide,
  slideEdits,
  type SlidePatch,
  type SlideTheme,
  type TextLayout,
  tableCut,
  textLayouts,
  timelineCut,
} from "@/lib/project-docs/slides";
import { cn } from "@/lib/utils";
import { HoverGlide } from "@/components/ui/hover-glide";
import { PictureSearch, type PictureSearchHandle, pictureDrag } from "./picture-search";
import { useSaveOnLeave } from "./save-on-leave";
import { SlidePresenter } from "./slide-presenter";
import { AnimationButton } from "./slide-animation";
import { ThemeButton } from "./slide-theme";
import { useFramed } from "./tool-frame";
import { type SlideFigure, SlideView, slideCss, slidePrintCss } from "./slide-view";
import { useLatest } from "./undo";

/*
 * The slides editor both decks share: the defense slides built from the
 * report (slides-editor.tsx) and the Slides tool's own presentation
 * (presentation-editor.tsx). Beside the open slide, the slides in order; under
 * it, the slide's fields for its layout. Present mode, the keys, printing to
 * PDF and the theme are here; loading, saving and PowerPoint are the page's.
 */

export type SaveState = "idle" | "saving" | "saved" | "error";

/** Anything a deck page saves: its slides, theme and when it last changed. */
type SavedDeck = { slides: Slide[]; theme?: SlideTheme; updatedAt: string };

/**
 * A deck kept in this browser: saved a moment after each edit, and at once on
 * leaving the page, reloading it, or closing or hiding the tab; another tab
 * saving the same deck makes this one stale, and it stops saving (as the writer
 * does). `channelName` is the deck's own, so saving one deck never makes
 * another stale.
 */
export function useDeckSaving<D extends SavedDeck>(channelName: string, save: (deck: D) => Promise<void>) {
  const [deck, setDeck] = useState<D | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const latestDeck = useLatest(deck);
  const [stale, setStale] = useState(false);
  const staleNow = useLatest(stale);
  const saveLatest = useLatest(save);
  const channel = useRef<{ tab: string; channel: BroadcastChannel } | null>(null);
  // Set by the student's edits (and a new deck), so loading one isn't saved straight back.
  const dirty = useRef(false);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    // Made here, not during render: the page is prerendered.
    const tab = crypto.randomUUID();
    const opened = new BroadcastChannel(channelName);
    opened.onmessage = (event: MessageEvent<{ tab?: string }>) => {
      if (event.data?.tab && event.data.tab !== tab) setStale(true);
    };
    channel.current = { tab, channel: opened };
    return () => {
      opened.close();
      channel.current = null;
    };
  }, [channelName]);

  /** Saves the deck and tells other tabs, so they know they're out of date. */
  const persist = useLatest(async (saving: D) => {
    await saveLatest.current(saving);
    channel.current?.channel.postMessage({ tab: channel.current.tab });
  });

  const report = useLatest((saving: Promise<void>) => {
    setSaveState("saving");
    saving
      .then(() => setSaveState("saved"))
      .catch((error) => {
        console.error(error);
        setSaveState("error");
      });
  });

  // Save a moment after the last change.
  useEffect(() => {
    if (!deck || !dirty.current || stale) return;
    setSaveState("saving");
    const timer = window.setTimeout(() => {
      // Already saved, when the tab was hidden inside the moment.
      if (!dirty.current) return;
      dirty.current = false;
      report.current(persist.current(deck));
    }, 500);
    return () => window.clearTimeout(timer);
  }, [deck, stale, persist, report]);

  /** Saves an edit still waiting for that moment, at once. */
  const saveNow = useLatest(() => {
    if (dirty.current && latestDeck.current && !staleNow.current) {
      dirty.current = false;
      report.current(persist.current(latestDeck.current));
    }
  });
  // Leaving (or Next hiding the page) inside that moment saves at once; the page shows how that went when it's back.
  useEffect(() => () => saveNow.current(), [saveNow]);
  // So does a reload, a closed tab or a hidden one, which don't unmount the page.
  useSaveOnLeave(() => saveNow.current());

  /** Shows a deck just made and saves it at once, so it's what the next visit finds. */
  const showAndSave = useCallback(
    (made: D) => {
      setDeck(made);
      report.current(persist.current(made));
    },
    [persist, report],
  );

  /** The student's edit: the deck changes, and saves a moment later. */
  const edit = useCallback((change: (deck: D) => D) => {
    dirty.current = true;
    setDeck((current) => (current ? { ...change(current), updatedAt: new Date().toISOString() } : current));
  }, []);

  /** Shows a deck as it was loaded, without saving it. */
  return { deck, saveState, stale, show: setDeck, showAndSave, edit };
}

/** As the writer's own (editor.tsx), which these pages don't load: it would bring the whole writer. */
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Give the download a moment to start before the URL goes.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export type DeckWorkspaceProps = {
  /** The page's name in the top bar ("Defense slides"). */
  heading: string;
  slides: Slide[];
  theme?: SlideTheme;
  /** The small label on top of each content slide (the project's or the presentation's name). */
  label: string;
  /** What a title slide says above its title when its own line is empty ("Project defense"). */
  defaultKicker: string;
  /** What each figure and Gantt slide shows, by the slide's id. */
  figures: ReadonlyMap<string, SlideFigure>;
  saveState: SaveState;
  stale: boolean;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onSlides: (edit: (slides: Slide[]) => Slide[]) => void;
  onTheme: (theme: SlideTheme) => void;
  onPptx: () => void;
  exporting: boolean;
  /** The link at the start of the top bar (back to the report). */
  back?: ReactNode;
  /** The page's own buttons, before the theme (Rebuild). */
  actions?: ReactNode;
  /** Shown under the top bar (the report changed). */
  banner?: ReactNode;
  /** What an empty deck says, and its buttons besides Add a slide. */
  emptyText: string;
  emptyActions?: ReactNode;
  /** Under a figure slide's title box: where its picture comes from. */
  figureNote?: string;
  /**
   * Gives a picture slide the file the student chose, dropped or pasted (it stores the image and points the slide
   * at it). Without it, the picture layouts aren't offered: the defense slides take their figures from the report.
   */
  onImage?: (slideId: string, file: File, extra?: PictureExtra) => Promise<void>;
  /**
   * A panel beside the slide (the agent's chat): a third column from lg, in the slide's place below it. Kept on the
   * page while closed, so it keeps what it holds.
   */
  aside?: { open: boolean; panel: ReactNode };
};

export function DeckWorkspace({
  heading,
  slides,
  theme,
  label,
  defaultKicker,
  figures,
  saveState,
  stale,
  selectedId,
  onSelect,
  onSlides,
  onTheme,
  onPptx,
  exporting,
  back,
  actions,
  banner,
  emptyText,
  emptyActions,
  figureNote,
  onImage,
  aside,
}: DeckWorkspaceProps) {
  // The copy of the slides to print is on the page (until the print dialog closes), and the button waits for it.
  const [printing, setPrinting] = useState(false);
  const [preparing, setPreparing] = useState(false);
  // Present mode (the slide it starts on), and the list of keys.
  const [presentFrom, setPresentFrom] = useState<number | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  // Search pictures, in the right column: it follows the open slide while that slide takes a picture.
  const [picturesOpen, setPicturesOpen] = useState(false);
  const main = useRef<HTMLElement>(null);
  // Opening the agent's chat (from the bar above) puts it in front: the pictures close.
  const [chatWasOpen, setChatWasOpen] = useState(Boolean(aside?.open));
  if (Boolean(aside?.open) !== chatWasOpen) {
    setChatWasOpen(Boolean(aside?.open));
    if (aside?.open) setPicturesOpen(false);
  }

  // The editor's keys: arrows to move between slides, P to present, ? for the list. Not while typing, nor under a
  // dialog or popover (which have their own keys), nor in Present mode.
  useEffect(() => {
    const at = slides.findIndex((slide) => slide.id === selectedId);
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey) return;
      if (presentFrom !== null || shortcutsOpen) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, textarea, select, [contenteditable]:not([contenteditable=false])")) return;
      // The side panel's own buttons (pictures found) keep their keys.
      if (target?.closest("[data-side-panel]")) return;
      if (document.querySelector("[role=dialog], [role=menu]")) return;
      const select = (to: number) => {
        const slide = slides[Math.min(Math.max(to, 0), slides.length - 1)];
        if (slide) onSelect(slide.id);
      };
      if (event.altKey) {
        if (!selectedId || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
        onSlides((all) => slideEdits.move(all, selectedId, event.key === "ArrowUp" ? -1 : 1));
      } else if (["ArrowDown", "ArrowRight", "PageDown"].includes(event.key)) select(at + 1);
      else if (["ArrowUp", "ArrowLeft", "PageUp"].includes(event.key)) select(at < 0 ? 0 : at - 1);
      else if (event.key === "Home") select(0);
      else if (event.key === "End") select(slides.length - 1);
      else if (event.key === "p" && slides.length > 0) setPresentFrom(Math.max(at, 0));
      else if (event.key === "?") setShortcutsOpen(true);
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [slides, selectedId, presentFrom, shortcutsOpen, onSelect, onSlides]);

  /** The layouts offered when adding or switching a slide: the picture ones only where pictures can be added. */
  const layouts = onImage ? textLayouts : textLayouts.filter((layout) => !hasPicture(layout));

  /** A picture the student gave a slide; what goes wrong is said, not thrown. Says whether it went in. */
  const receiveImage = useCallback(
    async (slideId: string, file: File, extra?: PictureExtra) => {
      if (!onImage) return false;
      if (!file.type.startsWith("image/")) {
        toast.error("That isn't a picture. Use a PNG or JPEG.");
        return false;
      }
      try {
        await onImage(slideId, file, extra);
        return true;
      } catch (error) {
        console.error(error);
        toast.error(error instanceof Error ? error.message : "Couldn't add that picture.");
        return false;
      }
    },
    [onImage],
  );

  /**
   * A picture given to the open slide: a picture slide takes it, and a points slide becomes picture and text (its
   * points kept) to take it, so adding a picture never means making a new slide.
   */
  const pictureOnSlide = useCallback(
    (slide: Slide, file: File, extra?: PictureExtra) => {
      if (slide.layout === "points") onSlides((all) => slideEdits.patch(all, slide.id, { layout: "picture" }));
      return receiveImage(slide.id, file, extra);
    },
    [onSlides, receiveImage],
  );

  // Pasting a picture (a screenshot, a copied image) fills the open picture slide, even from a text box, as long as
  // the clipboard holds no text: then it's the text the student means to paste.
  const open = slides.find((slide) => slide.id === selectedId);
  const takesPicture = Boolean(onImage && open && picturesFit(open, layouts));
  useEffect(() => {
    if (!takesPicture || !open) return;
    function onPaste(event: ClipboardEvent) {
      const data = event.clipboardData;
      const file = [...(data?.files ?? [])].find((each) => each.type.startsWith("image/"));
      if (!file || data?.getData("text/plain") || !open) return;
      event.preventDefault();
      void pictureOnSlide(open, file);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [takesPicture, open, pictureOnSlide]);

  function remove(id: string) {
    const previous = slides;
    const index = slides.findIndex((slide) => slide.id === id);
    const removed = slides[index];
    onSlides((all) => slideEdits.remove(all, id));
    const neighbour = slides[index + 1] ?? slides[index - 1];
    onSelect(neighbour?.id ?? null);
    toast(`Removed "${removed?.title || "Untitled slide"}"`, {
      action: {
        label: "Undo",
        onClick: () => {
          onSlides(() => previous);
          onSelect(id);
        },
      },
    });
  }

  /** Takes the picture off a slide (by its Remove button, or dragged off the slide); the toast's Undo puts it back. */
  function removePicture(slide: Slide) {
    const before = slide.image;
    onSlides((all) => slideEdits.patch(all, slide.id, { image: { alt: imageOf(slide).alt } }));
    // The picture's file stays in this browser until the editor next opens, so Undo can point back at it.
    toast("Picture removed", {
      action: { label: "Undo", onClick: () => onSlides((all) => slideEdits.patch(all, slide.id, { image: before })) },
    });
  }

  /** Drops an empty picture's box: the slide becomes text only (its title and points stay); Undo brings the box back. */
  function noPicture(slide: Slide) {
    const before = slide.layout;
    onSlides((all) => slideEdits.patch(all, slide.id, { layout: "points" }));
    toast("Picture box removed", {
      action: { label: "Undo", onClick: () => onSlides((all) => slideEdits.patch(all, slide.id, { layout: before })) },
    });
  }

  function add(layout: TextLayout = "points", afterId: string | null = selectedId) {
    const slide = newSlide(layout);
    onSlides((all) => slideEdits.add(all, afterId, slide));
    onSelect(slide.id);
    // The new slide's title box, once it's on the page.
    window.setTimeout(() => document.getElementById(`sd-title-${slide.id}`)?.focus(), 0);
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

  const index = slides.findIndex((slide) => slide.id === selectedId);
  const selected = index >= 0 ? slides[index] : undefined;
  const showPictures = Boolean(picturesOpen && onImage && selected && hasPicture(selected.layout));
  /** Search pictures, to put a result dropped on the slide; and the result being dragged from it. */
  const search = useRef<PictureSearchHandle>(null);
  const draggedPicture = useRef<OpenversePicture | null>(null);
  const sideOpen = showPictures || Boolean(aside?.open);
  /** Closes the pictures and hands the focus back to the button that opened them. */
  const closePictures = () => {
    setPicturesOpen(false);
    requestAnimationFrame(() => document.getElementById(pictureSearchButton)?.focus());
  };
  /** Opens Search pictures beside the slide, or closes it. */
  const toggleSearch = () => {
    if (picturesOpen) return closePictures();
    setPicturesOpen(true);
    // Beside the pictures, the slide is what they're picked for: bring it into view (wide screens; on a phone the
    // panel stands in its place).
    if (window.matchMedia("(min-width: 64rem)").matches) {
      main.current?.scrollTo({ top: 0, behavior: "smooth" });
    }
  };
  const total = slides.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <style>{slideCss}</style>
      {printing
        ? createPortal(
            <>
              <style>{slidePrintCss}</style>
              <div id="sd-print-host">
                {slides.map((slide, at) => (
                  <SlideView
                    key={slide.id}
                    slide={slide}
                    number={at + 1}
                    total={total}
                    project={label}
                    defaultKicker={defaultKicker}
                    figure={figures.get(slide.id)}
                    theme={theme}
                  />
                ))}
              </div>
            </>,
            document.body,
          )
        : null}

      <DeckTopBar heading={heading}>
        {back}
        {stale ? null : <SaveStatus state={saveState} />}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {actions}
          <ThemeButton
            theme={theme ?? defaultTheme}
            onChange={onTheme}
            preview={slides[0] ? { slides, figures, label, defaultKicker } : undefined}
          />
          <AnimationButton
            theme={theme ?? defaultTheme}
            onChange={onTheme}
            preview={slides[0] ? { slides, figures, label, defaultKicker } : undefined}
          />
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
              onClick={onPptx}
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
      </DeckTopBar>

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

      {banner}

      <div
        className={cn(
          "grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]",
          sideOpen
            ? "lg:grid-cols-[13rem_minmax(0,1fr)_21rem] xl:grid-cols-[16rem_minmax(0,1fr)_24rem]"
            : "lg:grid-cols-[16rem_minmax(0,1fr)]",
        )}
      >
        <SlideList
          slides={slides}
          selectedId={selectedId}
          label={label}
          defaultKicker={defaultKicker}
          figures={figures}
          onSelect={onSelect}
          onReorder={(id, beforeId) => {
            onSlides((all) => slideEdits.moveTo(all, id, beforeId));
            onSelect(id);
          }}
          actions={{
            present: (id) =>
              setPresentFrom(
                Math.max(
                  0,
                  slides.findIndex((slide) => slide.id === id),
                ),
              ),
            duplicate: (id) => {
              const copyId = newId();
              onSlides((all) => slideEdits.duplicate(all, id, copyId));
              onSelect(copyId);
            },
            addAfter: (id) => add("points", id),
            move: (id, direction) => onSlides((all) => slideEdits.move(all, id, direction)),
            remove,
          }}
          theme={theme}
        />
        {/* Below lg, a panel beside the slides (the agent) takes the slide's place; the strip above shows the slides. */}
        <main
          ref={main}
          className={cn("min-h-0 overflow-y-auto overscroll-contain", sideOpen ? "max-lg:hidden" : undefined)}
        >
          {selected ? (
            <div className="mx-auto grid max-w-4xl gap-6 px-4 py-5 sm:px-8 sm:py-8">
              <FileDrop
                onFile={takesPicture ? (file) => pictureOnSlide(selected, file) : undefined}
                onFound={
                  showPictures
                    ? () => {
                        const picture = draggedPicture.current;
                        draggedPicture.current = null;
                        if (picture) void search.current?.pick(picture);
                      }
                    : undefined
                }
              >
                <SlideView
                  slide={selected}
                  number={index + 1}
                  total={total}
                  project={label}
                  defaultKicker={defaultKicker}
                  figure={figures.get(selected.id)}
                  theme={theme}
                  edit={(patch) => onSlides((all) => slideEdits.patch(all, selected.id, patch))}
                  picture={
                    onImage && hasPicture(selected.layout)
                      ? {
                          onFile: (file) => receiveImage(selected.id, file),
                          onSearch: toggleSearch,
                          searchOpen: showPictures,
                          onRemove: () => removePicture(selected),
                          onNoPicture: () => noPicture(selected),
                          searchId: pictureSearchButton,
                        }
                      : undefined
                  }
                  placeholders
                  className="shadow-float"
                />
              </FileDrop>
              <SlideForm
                key={selected.id}
                slide={selected}
                layouts={layouts}
                takesPictures={Boolean(onImage)}
                number={index + 1}
                total={total}
                defaultKicker={defaultKicker}
                theme={theme}
                figureNote={figureNote}
                onChange={(patch) => onSlides((all) => slideEdits.patch(all, selected.id, patch))}
                onMove={(direction) => onSlides((all) => slideEdits.move(all, selected.id, direction))}
                onAdd={add}
                onRemove={() => remove(selected.id)}
              />
            </div>
          ) : (
            <div className="mx-auto grid max-w-md justify-items-start gap-3 px-6 py-16 text-sm text-ink-soft">
              <h2 className="text-lg font-medium text-ink">No slides left</h2>
              <p>{emptyText}</p>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => add()}>
                  <Plus size={14} aria-hidden /> Add a slide
                </Button>
                {emptyActions}
              </div>
            </div>
          )}
        </main>
        {aside ? (
          // Pictures take the column while open; the agent's chat stays on the page behind them.
          <div
            data-side-panel
            className={cn(
              "flex min-h-0 min-w-0 flex-col lg:border-l lg:border-line",
              (!aside.open || showPictures) && "hidden",
            )}
          >
            {aside.panel}
          </div>
        ) : null}
        {showPictures && selected ? (
          <div data-side-panel className="flex min-h-0 min-w-0 flex-col overflow-y-auto lg:border-l lg:border-line">
            <PictureSearch
              ref={search}
              key={selected.id}
              initialQuery={imageOf(selected).alt.trim() || selected.title.trim()}
              slideLabel={`slide ${index + 1}`}
              onPick={async (picture) => {
                const { file, extra } = await pictureFromSearch(picture);
                if (!(await receiveImage(selected.id, file, extra)))
                  throw new Error("The slide didn't take the picture.");
                // On a phone the panel stands in the slide's place: back to the slide to see it.
                if (!window.matchMedia("(min-width: 64rem)").matches) closePictures();
              }}
              onDragPicture={(picture) => {
                draggedPicture.current = picture;
              }}
              onClose={closePictures}
            />
          </div>
        ) : null}
      </div>

      {presentFrom !== null ? (
        <SlidePresenter
          slides={slides}
          theme={theme}
          project={label}
          defaultKicker={defaultKicker}
          figures={figures}
          startIndex={presentFrom}
          onClose={(stoppedOn) => {
            setPresentFrom(null);
            const stopped = slides[stoppedOn];
            if (stopped) onSelect(stopped.id);
          }}
        />
      ) : null}
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </div>
  );
}

/** The slides in order, as thumbnails: a column beside the slide from lg up, a strip across the top below it. */
function SlideList({
  slides,
  selectedId,
  label,
  defaultKicker,
  figures,
  onSelect,
  onReorder,
  actions,
  theme,
}: {
  slides: Slide[];
  selectedId: string | null;
  label: string;
  defaultKicker: string;
  figures: ReadonlyMap<string, SlideFigure>;
  onSelect: (id: string) => void;
  /** A thumbnail dragged to a new place: before `beforeId`, or to the end when that's null. */
  onReorder: (id: string, beforeId: string | null) => void;
  /** What a thumbnail's right-click menu does (each also has a button or a key elsewhere). */
  actions: SlideActions;
  theme?: SlideTheme;
}) {
  const list = useRef<HTMLOListElement>(null);
  /** The slide being dragged, and where it would land (before that slide; null is the end). */
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropBefore, setDropBefore] = useState<string | null | undefined>(undefined);
  const endDrag = () => {
    setDragging(null);
    setDropBefore(undefined);
  };
  // A drop that leaves the slide where it is (on itself, or just after it) draws no line.
  const draggedAt = slides.findIndex((slide) => slide.id === dragging);
  const lands =
    dragging !== null &&
    dropBefore !== undefined &&
    dropBefore !== dragging &&
    dropBefore !== (slides[draggedAt + 1]?.id ?? null);
  /** Where the pointer would drop: before the first thumbnail whose middle it hasn't passed (a column from lg up, a strip below). */
  function dropTarget(event: React.DragEvent<HTMLOListElement>) {
    const column = getComputedStyle(event.currentTarget).flexDirection === "column";
    for (const item of event.currentTarget.querySelectorAll<HTMLElement>("[data-slide]")) {
      const box = item.getBoundingClientRect();
      if (column ? event.clientY < box.top + box.height / 2 : event.clientX < box.left + box.width / 2) {
        return item.dataset.slide ?? null;
      }
    }
    return null;
  }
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
        onDragOver={(event) => {
          if (!dragging || !event.dataTransfer.types.includes(slideDrag)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          const target = dropTarget(event);
          if (target !== dropBefore) setDropBefore(target);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropBefore(undefined);
        }}
        onDrop={(event) => {
          if (!dragging || !event.dataTransfer.types.includes(slideDrag)) return;
          event.preventDefault();
          if (lands && dropBefore !== undefined) onReorder(dragging, dropBefore);
          endDrag();
        }}
      >
        {slides.map((slide, index) => {
          const current = slide.id === selectedId;
          const lineBefore = lands && dropBefore === slide.id;
          const lineAfter = lands && dropBefore === null && index === slides.length - 1;
          return (
            <li key={slide.id} data-slide={slide.id} className="relative shrink-0 lg:shrink">
              {lineBefore || lineAfter ? (
                <span
                  aria-hidden
                  className={cn(
                    "pointer-events-none absolute bg-ink max-lg:inset-y-0 max-lg:w-0.5 lg:inset-x-0 lg:h-0.5",
                    lineBefore ? "max-lg:-left-[7px] lg:-top-[7px]" : "max-lg:-right-[7px] lg:-bottom-[7px]",
                  )}
                />
              ) : null}
              <ContextMenu>
                <ContextMenuTrigger asChild>
                  <button
                    type="button"
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData(slideDrag, slide.id);
                      event.dataTransfer.effectAllowed = "move";
                      setDragging(slide.id);
                    }}
                    onDragEnd={endDrag}
                    onClick={() => onSelect(slide.id)}
                    aria-current={current ? "true" : undefined}
                    aria-label={`Slide ${index + 1}: ${slide.title || "Untitled"}`}
                    className={cn(
                      // The thumbnail's pictures would drag themselves, not the slide.
                      "group flex w-36 cursor-grab items-start gap-2 text-left active:cursor-grabbing lg:w-full [&_img]:pointer-events-none",
                      dragging === slide.id && "opacity-40",
                    )}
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
                          project={label}
                          defaultKicker={defaultKicker}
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
                </ContextMenuTrigger>
                <ContextMenuContent aria-label={`Slide ${index + 1}`}>
                  <ContextMenuItem icon={<Play size={14} />} shortcut="P" onSelect={() => actions.present(slide.id)}>
                    Present from here
                  </ContextMenuItem>
                  <ContextMenuItem icon={<Copy size={14} />} onSelect={() => actions.duplicate(slide.id)}>
                    Duplicate
                  </ContextMenuItem>
                  <ContextMenuItem icon={<Plus size={14} />} onSelect={() => actions.addAfter(slide.id)}>
                    Add a slide after
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    icon={<ArrowUp size={14} />}
                    shortcut="Alt ↑"
                    disabled={index === 0}
                    onSelect={() => actions.move(slide.id, -1)}
                  >
                    Move up
                  </ContextMenuItem>
                  <ContextMenuItem
                    icon={<ArrowDown size={14} />}
                    shortcut="Alt ↓"
                    disabled={index === slides.length - 1}
                    onSelect={() => actions.move(slide.id, 1)}
                  >
                    Move down
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem icon={<Trash size={14} />} danger onSelect={() => actions.remove(slide.id)}>
                    Delete
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

type SlideActions = {
  present: (id: string) => void;
  duplicate: (id: string) => void;
  addAfter: (id: string) => void;
  move: (id: string, direction: -1 | 1) => void;
  remove: (id: string) => void;
};

/** What a dragged thumbnail carries: its slide's id, and only this editor takes it. */
const slideDrag = "application/x-hernehoraa-slide";

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((item, at) => item === b[at]);

/**
 * A box of lines, one a line (points, the lines under a title, presenters):
 * it keeps what's typed, blank lines too while writing, and the slide gets the
 * lines from it. Typing on the slide changes them too, and the box follows.
 */
function LinesField({
  label,
  hint,
  lines,
  onLines,
  rows = 5,
}: {
  label: string;
  hint?: string;
  lines: string[];
  onLines: (lines: string[]) => void;
  rows?: number;
}) {
  const ids = useFieldIds();
  const [text, setText] = useState(() => pointsText(lines));
  if (!sameList(pointsFromText(text), pointsFromText(pointsText(lines)))) setText(pointsText(lines));
  return (
    <Field label={label} htmlFor={ids("lines")} hint={hint}>
      <Textarea
        id={ids("lines")}
        value={text}
        rows={Math.min(12, Math.max(rows, text.split("\n").length + 1))}
        onChange={(event) => {
          setText(event.target.value);
          onLines(pointsFromText(event.target.value));
        }}
      />
    </Field>
  );
}

/** The open slide's layout and fields, and the buttons that move, add and remove slides. */
function SlideForm({
  slide,
  layouts,
  takesPictures,
  number,
  total,
  defaultKicker,
  theme,
  figureNote,
  onChange,
  onMove,
  onAdd,
  onRemove,
}: {
  slide: Slide;
  /** The deck's look: a slide's points follow its marker until the slide picks its own. */
  theme?: SlideTheme;
  /** The layouts the Layout box offers. */
  layouts: readonly TextLayout[];
  /** The deck takes pictures the student adds (unset: the defense slides, whose figures come from the report). */
  takesPictures: boolean;
  number: number;
  total: number;
  defaultKicker: string;
  figureNote?: string;
  onChange: (patch: SlidePatch) => void;
  onMove: (direction: -1 | 1) => void;
  onAdd: (layout: TextLayout) => void;
  onRemove: () => void;
}) {
  const ids = useFieldIds();
  const figure = slide.layout === "figure" || slide.layout === "gantt";
  const titleLabel = slide.layout === "quote" ? "Quote" : slide.layout === "section" ? "Section name" : "Slide title";
  const [left, right] = columnsOf(slide);
  const setColumn = (at: 0 | 1, column: Partial<typeof left>) => {
    const columns = columnsOf(slide);
    columns[at] = { ...columns[at], ...column };
    onChange({ columns });
  };
  const pointsLike = slide.layout === "points" || slide.layout === "picture";
  return (
    <section aria-label={`Slide ${number}`} className="@container grid gap-6">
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
          {takesPictures && picturesFit(slide, layouts) && !hasPicture(slide.layout) ? (
            <Tip label="Make this slide picture and text, keeping its points">
              <Button variant="ghost" size="sm" onClick={() => onChange({ layout: "picture" })}>
                <ImageIcon size={14} aria-hidden /> Add a picture
              </Button>
            </Tip>
          ) : null}
          <AddSlideMenu layouts={layouts} onAdd={onAdd} />
          <Button variant="ghost" size="sm" onClick={onRemove} className="hover:text-danger">
            <Trash size={14} aria-hidden /> Remove
          </Button>
        </div>
      </div>
      {figure ? null : (
        <FormSection title="Layout" hint="How the slide is set out.">
          <div className={cn("grid gap-5", pointStyleLayouts.includes(slide.layout) && "@lg:grid-cols-2")}>
            <Field label="Layout" htmlFor={ids("layout")}>
              <Select
                id={ids("layout")}
                value={slide.layout}
                onChange={(event) => onChange({ layout: event.target.value as TextLayout })}
              >
                {layouts.map((layout) => (
                  <option key={layout} value={layout}>
                    {layoutNames[layout]}
                  </option>
                ))}
              </Select>
            </Field>
            {pointStyleLayouts.includes(slide.layout) ? (
              <Field label="Points as" htmlFor={ids("point-style")}>
                <Select
                  id={ids("point-style")}
                  value={pointStyleOf(slide, theme)}
                  onChange={(event) => onChange({ pointStyle: event.target.value as PointStyle })}
                >
                  {pointStyles.map((style) => (
                    <option key={style} value={style}>
                      {pointStyleNames[style]}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}
          </div>
        </FormSection>
      )}
      <FormSection title="Text" hint="What the slide says.">
        {slide.layout === "title" ? (
          <Field
            label="Above the title"
            htmlFor={ids("kicker")}
            hint={`The course or the event, e.g. Software Engineering, BCA 4th semester.${
              defaultKicker ? ` Left empty, it says "${defaultKicker}".` : ""
            }`}
          >
            <Input
              id={ids("kicker")}
              value={slide.kicker ?? ""}
              onChange={(event) => onChange({ kicker: event.target.value })}
            />
          </Field>
        ) : null}
        <Field label={titleLabel} htmlFor={`sd-title-${slide.id}`}>
          {slide.layout === "quote" ? (
            <Textarea
              id={`sd-title-${slide.id}`}
              value={slide.title}
              rows={3}
              onChange={(event) => onChange({ title: event.target.value })}
            />
          ) : (
            <Input
              id={`sd-title-${slide.id}`}
              value={slide.title}
              onChange={(event) => onChange({ title: event.target.value })}
            />
          )}
        </Field>
        {figure ? (
          <p className="border-l-2 border-line-strong pl-3 text-xs leading-relaxed text-ink-muted">{figureNote}</p>
        ) : slide.layout === "columns" ? (
          <div className="grid gap-5 @lg:grid-cols-2">
            {([left, right] as const).map((column, at) => (
              <div key={at} className="grid content-start gap-5">
                <Field label={at === 0 ? "Left heading" : "Right heading"} htmlFor={ids(`column-${at}`)}>
                  <Input
                    id={ids(`column-${at}`)}
                    value={column.title}
                    onChange={(event) => setColumn(at as 0 | 1, { title: event.target.value })}
                  />
                </Field>
                <LinesField
                  label={at === 0 ? "Left points" : "Right points"}
                  hint="One point a line."
                  lines={column.points}
                  onLines={(points) => setColumn(at as 0 | 1, { points })}
                />
              </div>
            ))}
          </div>
        ) : slide.layout === "stat" ? (
          <>
            <Field label="The number" htmlFor={ids("value")} hint='Short: "68%", "3x", "Rs 1.2 lakh".'>
              <Input
                id={ids("value")}
                value={slide.value ?? ""}
                onChange={(event) => onChange({ value: event.target.value })}
              />
            </Field>
            <LinesField
              label="Lines under it"
              hint="What the number means, one line each."
              lines={slide.points}
              onLines={(points) => onChange({ points })}
              rows={3}
            />
          </>
        ) : slide.layout === "table" || slide.layout === "timeline" ? (
          <>
            <LinesField
              label={slide.layout === "table" ? "Rows" : "Steps"}
              hint={
                slide.layout === "table"
                  ? "One row a line, cells split with |. The first row is the header."
                  : "One step a line: when | what, e.g. Week 1 | Survey the villages."
              }
              lines={slide.points}
              onLines={(points) => onChange({ points })}
              rows={5}
            />
            {slide.layout === "table" && tableCut(slide.points) ? (
              <p className="-mt-3 text-xs text-ink-muted">Only the first 10 rows and 6 columns show on the slide.</p>
            ) : slide.layout === "timeline" && timelineCut(slide.points) ? (
              <p className="-mt-3 text-xs text-ink-muted">Only the first 7 steps show on the slide.</p>
            ) : null}
          </>
        ) : slide.layout === "photo" ? null : (
          <LinesField
            label={pointsLike ? "Points" : slide.layout === "quote" ? "Who said it" : "Lines under the title"}
            hint={
              pointsLike
                ? "One point a line. Keep them short: you say the rest out loud."
                : slide.layout === "quote"
                  ? 'e.g. "Steve Jobs, 2005". One line each.'
                  : "One line each."
            }
            lines={slide.points}
            onLines={(points) => onChange({ points })}
            rows={pointsLike ? 5 : 3}
          />
        )}
      </FormSection>
      {takesPictures && hasPicture(slide.layout) ? (
        <FormSection
          title="Picture"
          hint={
            slide.layout === "photo"
              ? "Fills the slide behind the title. Choose, search, drop or paste it on the slide; drag it off the slide to remove it."
              : "Sits beside the points. Choose, search, drop or paste it on the slide. Click it and drag a corner to resize it, or drag it off the slide to remove it."
          }
        >
          <ImageField
            alt={imageOf(slide).alt}
            credit={imageOf(slide).id ? imageOf(slide).credit : undefined}
            source={imageOf(slide).source}
            onAlt={(alt) => onChange({ image: { ...imageOf(slide), alt } })}
          />
        </FormSection>
      ) : null}
      {slide.layout === "title" ? (
        <FormSection title="People" hint="Who presents it, and to whom.">
          <div className="grid gap-5 @lg:grid-cols-2">
            <LinesField
              label="Presented by"
              hint="One a line, e.g. Sita Sharma (Roll no. 12)."
              lines={slide.by ?? []}
              onLines={(by) => onChange({ by })}
              rows={3}
            />
            <LinesField
              label="Presented to"
              hint="One a line, e.g. Ram Thapa, Lecturer."
              lines={slide.to ?? []}
              onLines={(to) => onChange({ to })}
              rows={3}
            />
          </div>
        </FormSection>
      ) : null}
      <FormSection title="Notes" hint="Only for you, never on the slide.">
        <Field
          label="Speaker notes"
          htmlFor={ids("notes")}
          hint="Shown in Present mode (press N) and in PowerPoint's notes."
        >
          <Textarea
            id={ids("notes")}
            value={slide.notes ?? ""}
            rows={3}
            onChange={(event) => onChange({ notes: event.target.value })}
          />
        </Field>
      </FormSection>
    </section>
  );
}

/**
 * One titled part of the slide form: the title and what it's for on the left, its fields on the right; stacked when
 * the form is narrow (a phone, or beside an open panel).
 */
function FormSection({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  // A heading, not a labelled group: a group named "Layout" would share its name with the Layout box.
  return (
    <div className="grid gap-4 border-t border-line pt-5 @2xl:grid-cols-[10rem_minmax(0,1fr)] @2xl:gap-8">
      <div className="grid content-start gap-1">
        <h2 className="text-[13px] font-medium text-ink">{title}</h2>
        <p className="text-xs leading-relaxed text-ink-muted">{hint}</p>
      </div>
      <div className="grid min-w-0 content-start gap-5">{children}</div>
    </div>
  );
}

/**
 * Takes a picture dropped on what it wraps (the big slide, or the picture field): a file, or with `onFound` a result
 * dragged from Search pictures. Without `onFile` it wraps nothing extra. While one is over it, the wrapped box gets
 * an outline.
 */
type PictureExtra = { credit?: string; source?: string; alt?: string };

function FileDrop({
  onFile,
  onFound,
  className,
  children,
}: {
  onFile?: (file: File) => Promise<unknown>;
  /** A result from Search pictures was dropped (the panel knows which one). */
  onFound?: () => void;
  className?: string;
  children: ReactNode;
}) {
  const [over, setOver] = useState(false);
  if (!onFile) return <>{children}</>;
  const found = (event: React.DragEvent) => Boolean(onFound) && event.dataTransfer.types.includes(pictureDrag);
  const carriesFile = (event: React.DragEvent) => event.dataTransfer.types.includes("Files") || found(event);
  return (
    <div
      className={cn(className, over && "outline-2 outline-offset-4 outline-ink outline-dashed")}
      onDragOver={(event) => {
        if (!carriesFile(event)) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(event) => {
        if (!carriesFile(event)) return;
        event.preventDefault();
        setOver(false);
        if (found(event)) return onFound?.();
        const file = event.dataTransfer.files[0];
        if (file) void onFile(file);
      }}
    >
      {children}
    </div>
  );
}

const pictureSearchButton = "sd-picture-search";

/** Whether a slide can take a picture: a picture slide, or a points slide (it becomes picture and text). */
function picturesFit(slide: Slide, layouts: readonly TextLayout[]) {
  return hasPicture(slide.layout) || (slide.layout === "points" && layouts.includes("picture"));
}

/** A picture found by search as the file and credit the slide keeps. */
async function pictureFromSearch(picture: OpenversePicture) {
  const file = await pictureFile(picture);
  const link = picture.foreign_landing_url;
  const extra: PictureExtra = {
    credit: creditOf(picture).slice(0, slideLimits.credit),
    source: link && /^https?:\/\//i.test(link) && link.length <= slideLimits.source ? link : undefined,
    alt: picture.title.trim().slice(0, slideLimits.alt) || undefined,
  };
  return { file, extra };
}

/** A picture slide's picture, as the form has it: what it shows (its alt text), and the credit of one found by search. */
function ImageField({
  alt,
  credit,
  source,
  onAlt,
}: {
  alt: string;
  /** The credit of a picture found by search, and its work's page. */
  credit?: string;
  source?: string;
  onAlt: (alt: string) => void;
}) {
  const ids = useFieldIds();
  return (
    <div className="grid gap-3">
      <Field
        label="Describe the picture"
        htmlFor={ids("alt")}
        hint="What it shows, e.g. a photo of the water filter. It's the picture's alt text, and what the empty box says until you add one."
      >
        <Input id={ids("alt")} value={alt} onChange={(event) => onAlt(event.target.value)} />
      </Field>
      {credit ? (
        <p className="text-xs text-ink-muted">
          Credit: {credit}
          {source ? (
            <>
              {" "}
              (
              <a href={source} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">
                source
              </a>
              )
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

const menuItem = "flex cursor-default items-center gap-2.5 px-2.5 py-2 text-[13px] text-ink outline-none";

/** Add a slide after the open one, in the layout picked. */
function AddSlideMenu({ layouts, onAdd }: { layouts: readonly TextLayout[]; onAdd: (layout: TextLayout) => void }) {
  // Set when a layout is picked: then the new slide's title box keeps the focus, rather than the menu's button.
  const picked = useRef(false);
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="ghost" size="sm">
          <Plus size={14} aria-hidden /> Add a slide <CaretDown size={11} aria-hidden />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          collisionPadding={8}
          className="z-50 w-48 border border-line bg-surface p-1 shadow-float animate-fade"
          onCloseAutoFocus={(event) => {
            if (!picked.current) return;
            picked.current = false;
            event.preventDefault();
          }}
        >
          <HoverGlide items='[role^="menuitem"]'>
            {layouts.map((layout) => (
              <DropdownMenu.Item
                key={layout}
                className={menuItem}
                onSelect={() => {
                  picked.current = true;
                  onAdd(layout);
                }}
              >
                {layoutNames[layout]}
              </DropdownMenu.Item>
            ))}
          </HoverGlide>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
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
        { keys: ["→", "Space"], does: "Next slide (or the next point, with points one by one)" },
        { keys: ["←", "Backspace"], does: "Previous slide" },
        { keys: ["Home", "End"], does: "First or last slide" },
        { keys: ["B"], does: "Black screen" },
        { keys: ["N"], does: "Speaker notes" },
        { keys: ["P"], does: "Points one by one, on or off" },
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

/** A deck page's top bar: home and the page's name, as the writer's (editor.tsx), then the page's own buttons. */
export function DeckTopBar({ heading, children }: { heading: string; children?: ReactNode }) {
  const framed = useFramed();
  if (framed) {
    // Under the site's top bar (a start step): its logo is the way home, so the bar is the tool's name.
    return (
      <header className="flex h-12 shrink-0 border-b border-line bg-paper">
        {/* In the nav's centred column, so the name starts under its logo (as the writer's). */}
        <div className="mx-auto flex w-full max-w-[1440px] items-center gap-3 px-4 sm:px-6">
          <h1 className="text-sm font-medium whitespace-nowrap text-ink">{heading}</h1>
          {children}
        </div>
      </header>
    );
  }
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
        <h1 className="sr-only text-sm font-medium whitespace-nowrap text-ink lg:not-sr-only">{heading}</h1>
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-1.5 px-3 sm:gap-3 sm:px-4">{children}</div>
    </header>
  );
}

/** While a deck page reads the browser's storage. */
export function DeckLoading({ heading }: { heading: string }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <DeckTopBar heading={heading} />
      <div className="flex flex-1 items-center justify-center gap-2 text-sm text-ink-muted">
        <Spinner /> Opening your slides…
      </div>
    </div>
  );
}
