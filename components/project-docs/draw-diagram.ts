import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

import { canvasPrintSize } from "@/lib/project-docs/canvas";
import { type CanvasDrawing, canvasElementTypes } from "@/lib/project-docs/model";

/*
 * A canvas drawing as the draft keeps it: the shapes, to open again on the
 * canvas, and an SVG of them for the pages and Word. Made by the canvas's
 * Done (diagram-canvas.tsx), and for a diagram the student's agent wrote,
 * straight from its shapes without opening the canvas. Excalidraw (large)
 * loads on the first use.
 */

/** Space around the drawing in its SVG, in canvas units. */
const PADDING = 12;

const kept = new Set<string>(canvasElementTypes);
type KeptType = (typeof canvasElementTypes)[number];
/** Whether a drawing may keep this shape (canvasElementTypes). */
export const isKept = <T extends ExcalidrawElement>(element: T): element is Extract<T, { type: KeptType }> =>
  kept.has(element.type);

/** The drawing of `elements`: an SVG of them on white, and its printed size. */
export async function drawingOf<T extends ExcalidrawElement & { type: KeptType }>(
  elements: readonly T[],
): Promise<CanvasDrawing> {
  const { exportToSvg } = await import("@excalidraw/excalidraw");
  const svgElement = await exportToSvg({
    elements,
    appState: { exportBackground: true, viewBackgroundColor: "#ffffff", exportWithDarkMode: false },
    files: null,
    exportPadding: PADDING,
  });
  // A line's name is cut out of it by a mask, which by default reaches only as far as the line's bounding box: none
  // across for an upright line, which then doesn't show at all, and a sliver for a nearly level one. Over the whole
  // drawing, the mask cuts out the name only.
  for (const mask of svgElement.querySelectorAll("mask")) mask.setAttribute("maskUnits", "userSpaceOnUse");
  const width = Number(svgElement.getAttribute("width"));
  const height = Number(svgElement.getAttribute("height"));
  if (!(width > 0 && height > 0)) throw new Error("The drawing has no size");
  return {
    elements: elements.map((element) => ({ ...element })),
    svg: svgElement.outerHTML,
    ...canvasPrintSize(width, height),
  };
}

/**
 * The drawing of a diagram laid out as shapes (er-canvas.ts and the like). Its
 * text is measured in the font loaded now: the canvas measures it again when
 * it opens, as it does a starter's.
 */
export async function drawSkeleton(skeleton: ExcalidrawElementSkeleton[]): Promise<CanvasDrawing> {
  const { convertToExcalidrawElements } = await import("@excalidraw/excalidraw");
  return drawingOf(convertToExcalidrawElements(skeleton).filter(isKept));
}
