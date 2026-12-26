"use client";

import "@/lib/project-docs/excalidraw-assets";
import "@excalidraw/excalidraw/index.css";

import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
  Excalidraw,
  getSceneVersion,
  MainMenu,
  restoreElements,
} from "@excalidraw/excalidraw";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawImperativeAPI, LibraryItems } from "@excalidraw/excalidraw/types";
import { CaretDown, Check } from "@phosphor-icons/react";
import { DropdownMenu } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { drawingOf, isKept } from "@/components/project-docs/draw-diagram";
import { canvasFont, canvasFontSize, followed } from "@/lib/project-docs/canvas";
import { libraryShapes } from "@/lib/project-docs/canvas-library";
import { restacked } from "@/lib/project-docs/class-canvas";
import { type CanvasDrawing, maxCanvasElements, maxCanvasSvgLength } from "@/lib/project-docs/model";
import { HoverGlide } from "@/components/ui/hover-glide";

/*
 * The full-screen canvas a diagram figure opens in (Excalidraw), for drawing
 * it freely: from the diagram drawn from the student's lists, or from what
 * they drew here before. Done keeps the shapes, to open again, and an SVG of
 * them for the pages and Word. Loaded only when a canvas opens: it's big.
 *
 * Pictures can't go on the canvas (its picture tool is off, which also
 * stops pasting and dropping them): the draft keeps the shapes, not image
 * files, so a picture would be lost when the canvas opened again. Nor can
 * web embeds (they'd load other sites): a drawing keeps only the shapes in
 * canvasElementTypes.
 */

export type CanvasStart = { elements: readonly unknown[] } | { skeleton: ExcalidrawElementSkeleton[] };

/** The diagrams the canvas can switch to, each starting over from its starter. */
export type CanvasSwitcher = {
  /** The diagram the figure is now. */
  current: string;
  kinds: { key: string; name: string }[];
  starter: (key: string) => ExcalidrawElementSkeleton[];
};

type Switch = { to: string; fresh: string[]; before: string[] };

const liveIds = (elements: readonly ExcalidrawElement[]) =>
  new Set(elements.filter((element) => !element.isDeleted).map((element) => element.id));

/** Whether a switch has been taken back: none of its starter's shapes are left, and some of the old ones are back. */
const undone = (each: Switch, live: Set<string>) =>
  !each.fresh.some((id) => live.has(id)) && each.before.some((id) => live.has(id));

/** The toast saying the drawing started over as another diagram (one at a time). */
const switchToast = "canvas-switched";

/** `element` deleted, as a new version of it, so the canvas's undo can bring it back. */
const deleted = (element: ExcalidrawElement): ExcalidrawElement => ({
  ...element,
  isDeleted: true,
  version: element.version + 1,
  versionNonce: Math.floor(Math.random() * 2 ** 31),
  updated: Date.now(),
});

/**
 * Resolves once the canvas's own font has loaded (Excalidraw adds its fonts
 * to the page as it opens), or false after `wait` ms without it.
 */
async function canvasFontLoaded(wait = 15_000) {
  const loaded = () =>
    [...document.fonts].some((face) => face.family.replace(/"/g, "") === "Liberation Sans" && face.status === "loaded");
  for (const until = Date.now() + wait; Date.now() < until;) {
    if (loaded()) return true;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return false;
}

/**
 * The shapes as they'd be with their text measured again in the font that's
 * loaded now, or null when none would change. Only text changes, as a new
 * version of it, so the canvas's undo takes the new sizes as where it stands;
 * the text being typed in (`editing`) stays as it is.
 */
function remeasured(elements: readonly ExcalidrawElement[], editing: string | undefined) {
  const fresh = new Map(
    restoreElements(elements, null, { refreshDimensions: true, repairBindings: true }).map((element) => [
      element.id,
      element,
    ]),
  );
  let changed = false;
  const next = elements.map((element) => {
    const after = fresh.get(element.id);
    if (element.type !== "text" || element.id === editing || after?.type !== "text") return element;
    const same = (["x", "y", "width", "height", "text"] as const).every((key) => after[key] === element[key]);
    if (same) return element;
    changed = true;
    return {
      ...after,
      version: element.version + 1,
      versionNonce: Math.floor(Math.random() * 2 ** 31),
      updated: Date.now(),
    };
  });
  return changed ? next : null;
}

/**
 * The canvas's own shape library (lib/project-docs/canvas-library.ts) as Excalidraw library items, named by
 * diagram ("ER: Weak entity"). Made once the canvas's font has loaded, so their text is measured in it.
 */
function libraryItems(): LibraryItems {
  const created = Date.now();
  return libraryShapes().map((item, index) => ({
    id: `hernehoraa-${index}`,
    status: "published",
    elements: convertToExcalidrawElements(item.shapes),
    created,
    name: `${item.diagram}: ${item.name}`,
  }));
}

/**
 * Makes the page outside `keep` inert (out of Tab's reach, clicks and the accessibility tree), and returns how to
 * undo it. On each level from the body down to a kept element, its siblings off the kept paths go inert; what was
 * inert already is left as it was.
 */
function inertOutside(keep: readonly Element[]): () => void {
  const paths = new Set<Element>();
  for (const element of keep) {
    for (let node: Element | null = element; node && node !== document.body; node = node.parentElement) paths.add(node);
  }
  const made: HTMLElement[] = [];
  for (const node of paths) {
    for (const sibling of node.parentElement?.children ?? []) {
      if (paths.has(sibling) || !(sibling instanceof HTMLElement) || sibling.inert) continue;
      sibling.inert = true;
      made.push(sibling);
    }
  }
  return () => {
    for (const element of made) element.inert = false;
  };
}

export default function DiagramCanvas({
  title,
  start,
  switcher,
  onDone,
  onClose,
}: {
  /** "Figure 4.1 Use Case Diagram" */
  title: string;
  start: CanvasStart;
  switcher?: CanvasSwitcher;
  /** With the diagram it's drawn as: `switcher.current`, or the one switched to. */
  onDone: (drawing: CanvasDrawing, kind: string) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState(switcher?.current ?? "");
  /**
   * Each switch: the diagram it started, its starter's shapes and the shapes it took away. A switch the canvas's undo
   * (or the toast's) has taken back has none of its shapes left and some of the old ones back; the diagram is the
   * latest one not taken back, so the menu follows undo and redo.
   */
  const switches = useRef<Switch[]>([]);
  const diagramOf = (elements: readonly ExcalidrawElement[]) => {
    const live = liveIds(elements);
    return switches.current.findLast((each) => !undone(each, live))?.to ?? switcher?.current ?? "";
  };
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [initial] = useState(() => {
    const dark = document.documentElement.dataset.theme === "dark";
    try {
      const elements =
        "skeleton" in start
          ? convertToExcalidrawElements(start.skeleton)
          : restoreElements(start.elements as ExcalidrawElement[], null);
      return { elements, dark };
    } catch (error) {
      // A drawing from a draft file the canvas can't read: it would open empty and never load.
      console.error("Couldn't open the drawing", error);
      return { elements: null, dark };
    }
  });
  /** Whether its text has been measured in the canvas's font (see below); Done waits for it. */
  const [measured, setMeasured] = useState(false);
  /** The scene's version once the canvas has opened with the drawing, and whether it has changed since. */
  const openedAt = useRef<number | null>(null);
  const edited = useRef(false);

  // The text was measured before the canvas's font had loaded, in a stand-in font (a starter's always, a drawing's
  // when it was saved before the font came), so names would be cut off at their ends: once the font is in, measure
  // them again (and keep that as where the drawing started, if nothing's been changed yet).
  useEffect(() => {
    if (!api) return;
    let live = true;
    void canvasFontLoaded().then((loaded) => {
      if (!live) return;
      const elements = loaded
        ? remeasured(api.getSceneElementsIncludingDeleted(), api.getAppState().editingTextElement?.id)
        : null;
      if (elements) {
        api.updateScene({ elements, captureUpdate: CaptureUpdateAction.NEVER });
        if (!edited.current) openedAt.current = getSceneVersion(elements);
      }
      setMeasured(true);
      // The library's shapes, after the student's own (which last only while the canvas is open).
      try {
        void api.updateLibrary({ libraryItems: libraryItems(), merge: true });
      } catch (error) {
        console.error("Couldn't load the shape library", error);
      }
    });
    return () => {
      live = false;
    };
  }, [api]);

  useEffect(() => {
    if (initial.elements) return;
    toast.error("Couldn't open this drawing", {
      id: "canvas-unreadable",
      description: "It may be from a damaged draft file. Start again from the lists to draw it anew.",
    });
    onClose();
  }, [initial.elements, onClose]);

  // Its Undo works on this canvas only: it goes when the canvas does.
  useEffect(() => () => void toast.dismiss(switchToast), []);

  const dialog = useRef<HTMLDivElement>(null);
  /** The button that opened the canvas, to go back to on close. */
  const [opener] = useState(() => document.activeElement);
  // The page behind doesn't scroll while the canvas covers it, and it's out of reach: Tab stays on the canvas (and on
  // the toasts, whose Undo works on it). On close, the cursor goes back to the button that opened it.
  useEffect(() => {
    const node = dialog.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const toasts = document.querySelector('section[aria-label^="Notifications"]');
    const restore = node ? inertOutside(toasts ? [node, toasts] : [node]) : () => {};
    return () => {
      document.body.style.overflow = overflow;
      restore();
      // Only once it's gone: React's development run unmounts and mounts it again with the canvas still open.
      if (node?.isConnected) return;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [opener]);

  /** Starts the drawing over as another diagram; the canvas's undo, or Undo in the toast, brings the old one back. */
  function switchTo(next: string) {
    if (!api || !switcher || next === kind) return;
    let fresh: ExcalidrawElement[];
    try {
      fresh = convertToExcalidrawElements(switcher.starter(next));
    } catch (error) {
      console.error("Couldn't start that diagram", error);
      toast.error("Couldn't start that diagram");
      return;
    }
    const scene = api.getSceneElementsIncludingDeleted();
    const before = new Set(scene.filter((element) => !element.isDeleted).map((element) => element.id));
    // Switches taken back can't come again once this one is made (the canvas's redo is cleared too).
    const live = liveIds(scene);
    while (switches.current.length && undone(switches.current.at(-1)!, live)) switches.current.pop();
    switches.current.push({ to: next, fresh: fresh.map((element) => element.id), before: [...before] });
    api.updateScene({
      elements: [...scene.map((element) => (before.has(element.id) ? deleted(element) : element)), ...fresh],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    api.scrollToContent(fresh);
    setKind(next);
    edited.current = true;
    const name = switcher.kinds.find((each) => each.key === next)?.name ?? "diagram";
    toast(`Started over as: ${name}`, {
      id: switchToast,
      description: "Done makes the figure this diagram.",
      action: {
        label: "Undo",
        // Everything on the canvas now goes, and what was there before the switch comes back.
        onClick: () => {
          const elements = api
            .getSceneElementsIncludingDeleted()
            .map((element) =>
              before.has(element.id)
                ? { ...deleted(element), isDeleted: false }
                : element.isDeleted
                  ? element
                  : deleted(element),
            );
          api.updateScene({ elements, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
          api.scrollToContent();
          setKind(diagramOf(elements));
        },
      },
    });
  }

  function leave() {
    if (edited.current && !confirmLeave) setConfirmLeave(true);
    else onClose();
  }

  async function done() {
    if (!api || !initial.elements) return;
    const all = api.getSceneElements();
    const elements = all.filter(isKept);
    if (elements.length === 0) {
      toast.error("The canvas is empty", { description: "Draw your diagram, or Cancel to keep it as it was." });
      return;
    }
    const tooBig = () =>
      toast.error("The drawing is too big to keep", {
        description: "Take some shapes out (long pen strokes count the most), then Done again.",
      });
    if (elements.length > maxCanvasElements) return tooBig();
    setSaving(true);
    try {
      const drawing = await drawingOf(elements);
      if (drawing.svg.length > maxCanvasSvgLength) {
        setSaving(false);
        return tooBig();
      }
      if (elements.length < all.length) toast.warning("Pictures and web embeds on the canvas were left out");
      onDone(
        drawing,
        // As the drawing stands, whatever undo did since the menu last changed.
        diagramOf(api.getSceneElementsIncludingDeleted()),
      );
    } catch (error) {
      console.error("Couldn't save the canvas", error);
      toast.error("Couldn't save the drawing", { description: "Try Done again." });
      setSaving(false);
    }
  }

  // On the body: a transformed or clipped parent would otherwise hold a fixed overlay inside it.
  return createPortal(
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label={`${title}: canvas`}
      className="fixed inset-0 z-50 flex flex-col bg-paper"
    >
      <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-3 py-2 sm:px-4">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink">{title}</p>
          <p className="truncate text-xs text-ink-muted">
            Move, add or change anything. Done puts it in your document.
          </p>
        </div>
        {switcher && !confirmLeave ? (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <Button size="sm" variant="ghost" className="gap-1" disabled={!api || !measured || saving}>
                <span className="text-ink-muted">Diagram:</span>
                {switcher.kinds.find((each) => each.key === kind)?.name.replace(/ diagram$/, "") ?? "Other"}
                <CaretDown size={12} aria-hidden className="text-ink-muted" />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                // Back to the drawing, not the menu's button: the canvas's keys (Ctrl+Z among them) work only there.
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                  document.querySelector<HTMLElement>(".excalidraw-container")?.focus();
                }}
                align="end"
                sideOffset={4}
                collisionPadding={8}
                className="z-[60] w-64 border border-line bg-surface p-1 shadow-float animate-fade"
              >
                <HoverGlide items='[role^="menuitem"]'>
                  <DropdownMenu.Label className="px-2.5 pt-1.5 pb-1 font-mono text-[11px] text-ink-muted">
                    Switch to
                  </DropdownMenu.Label>
                  <DropdownMenu.RadioGroup value={kind} onValueChange={switchTo}>
                    {switcher.kinds.map((each) => (
                      <DropdownMenu.RadioItem
                        key={each.key}
                        value={each.key}
                        className="flex cursor-default items-center gap-2.5 px-2.5 py-1.5 text-[13px] text-ink outline-none"
                      >
                        <span className="grid size-4 shrink-0 place-items-center">
                          <DropdownMenu.ItemIndicator>
                            <Check size={13} weight="bold" aria-hidden />
                          </DropdownMenu.ItemIndicator>
                        </span>
                        {each.name}
                      </DropdownMenu.RadioItem>
                    ))}
                  </DropdownMenu.RadioGroup>
                  <DropdownMenu.Separator className="my-1 h-px bg-line" />
                  <p className="px-2.5 py-1.5 text-xs leading-snug text-ink-muted">
                    Starts the drawing over from that diagram&rsquo;s starter. Undo (or Ctrl+Z) brings this one back.
                  </p>
                </HoverGlide>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        ) : null}
        {confirmLeave ? (
          <>
            <span className="text-xs text-ink-soft">Leave without your changes?</span>
            <Button size="sm" variant="secondary" onClick={() => setConfirmLeave(false)}>
              Keep drawing
            </Button>
            <Button size="sm" variant="danger" onClick={onClose}>
              Leave
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="secondary" onClick={leave} disabled={saving}>
              Cancel
            </Button>
            <Button size="sm" onClick={done} disabled={!api || !measured} pending={saving}>
              Done
            </Button>
          </>
        )}
      </div>
      <div className="relative min-h-0 flex-1">
        <Excalidraw
          excalidrawAPI={setApi}
          onChange={(elements) => {
            // It opens empty and then loads the drawing: the first version with shapes is where it started.
            if (openedAt.current === null) {
              if (elements.length > 0) openedAt.current = getSceneVersion(elements);
            } else if (getSceneVersion(elements) !== openedAt.current) edited.current = true;
            // A class's part grown with its text pushes the parts under it down, and text by a line's end (an ER
            // diagram's 1 and N) follows that end: in the same undo step as what moved them.
            if (!api) return;
            const scene = api.getSceneElementsIncludingDeleted();
            if (switches.current.length) {
              const now = diagramOf(scene);
              if (now !== kind) setKind(now);
            }
            const pushed = restacked(scene);
            const moved = followed(pushed ?? scene);
            if (pushed || moved) {
              api.updateScene({ elements: moved ?? pushed!, captureUpdate: CaptureUpdateAction.EVENTUALLY });
            }
          }}
          initialData={{
            elements: initial.elements ?? [],
            appState: {
              viewBackgroundColor: "#ffffff",
              currentItemFontFamily: canvasFont,
              currentItemFontSize: canvasFontSize,
              currentItemRoughness: 0,
              currentItemStrokeWidth: 1,
              currentItemStrokeColor: "#000000",
              currentItemRoundness: "sharp",
            },
            scrollToContent: true,
          }}
          theme={initial.dark ? "dark" : "light"}
          name={title}
          autoFocus
          validateEmbeddable={false}
          UIOptions={{
            canvasActions: {
              changeViewBackgroundColor: false,
              export: false,
              loadScene: false,
              saveToActiveFile: false,
              saveAsImage: false,
              toggleTheme: null,
            },
            tools: { image: false },
          }}
          onPaste={(data) => {
            if (data.files && Object.keys(data.files).length > 0) {
              toast.error("Pictures can't go on the canvas", { description: "Add a picture to the figure instead." });
              return false;
            }
            return true;
          }}
        >
          {/* Its own menu, without Excalidraw's links out (GitHub, X, Discord). */}
          <MainMenu>
            <MainMenu.DefaultItems.SearchMenu />
            <MainMenu.DefaultItems.Help />
            <MainMenu.DefaultItems.ClearCanvas />
          </MainMenu>
        </Excalidraw>
      </div>
    </div>,
    document.body,
  );
}
