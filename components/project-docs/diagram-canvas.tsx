"use client";

import "@excalidraw/excalidraw/index.css";

import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
  Excalidraw,
  exportToSvg,
  getSceneVersion,
  MainMenu,
  restoreElements,
} from "@excalidraw/excalidraw";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { canvasFont, canvasFontSize, canvasPrintSize, followed } from "@/lib/project-docs/canvas";
import { restacked } from "@/lib/project-docs/class-canvas";
import {
  type CanvasDrawing,
  canvasElementTypes,
  maxCanvasElements,
  maxCanvasSvgLength,
} from "@/lib/project-docs/model";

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

/** Space around the drawing in its SVG, in canvas units. */
const PADDING = 12;

const kept = new Set<string>(canvasElementTypes);
const isKept = <T extends ExcalidrawElement>(
  element: T,
): element is Extract<T, { type: (typeof canvasElementTypes)[number] }> => kept.has(element.type);

/** The starter's shapes, with free-standing centred text moved to its middle (see use-case-canvas.ts). */
function fromSkeleton(skeleton: ExcalidrawElementSkeleton[]): ExcalidrawElement[] {
  return convertToExcalidrawElements(skeleton).map((element) =>
    element.type === "text" && !element.containerId && element.textAlign === "center"
      ? { ...element, x: element.x - element.width / 2 }
      : element,
  );
}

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

export default function DiagramCanvas({
  title,
  start,
  onDone,
  onClose,
}: {
  /** "Figure 4.1 Use Case Diagram" */
  title: string;
  start: CanvasStart;
  onDone: (drawing: CanvasDrawing) => void;
  onClose: () => void;
}) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [initial] = useState(() => {
    const dark = document.documentElement.dataset.theme === "dark";
    try {
      const elements =
        "skeleton" in start
          ? fromSkeleton(start.skeleton)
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

  // The page behind doesn't scroll while the canvas covers it.
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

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
      const svgElement = await exportToSvg({
        elements,
        appState: { exportBackground: true, viewBackgroundColor: "#ffffff", exportWithDarkMode: false },
        files: null,
        exportPadding: PADDING,
      });
      const width = Number(svgElement.getAttribute("width"));
      const height = Number(svgElement.getAttribute("height"));
      if (!(width > 0 && height > 0)) throw new Error("The drawing has no size");
      const svg = svgElement.outerHTML;
      if (svg.length > maxCanvasSvgLength) {
        setSaving(false);
        return tooBig();
      }
      if (elements.length < all.length) toast.warning("Pictures and web embeds on the canvas were left out");
      onDone({
        elements: elements.map((element) => ({ ...element })),
        svg,
        ...canvasPrintSize(width, height),
      });
    } catch (error) {
      console.error("Couldn't save the canvas", error);
      toast.error("Couldn't save the drawing", { description: "Try Done again." });
      setSaving(false);
    }
  }

  // On the body: a transformed or clipped parent would otherwise hold a fixed overlay inside it.
  return createPortal(
    <div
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
