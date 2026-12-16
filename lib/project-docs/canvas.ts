import type { FigureBlock } from "./model";
import { diagramWidth, maxDiagramHeight } from "./use-case";

/*
 * Drawings from the canvas (components/project-docs/diagram-canvas.tsx), in
 * the pages and in Word. The canvas is Excalidraw; its units are drawn a bit
 * bigger than they print, so its usual text sizes (16 and up) print at about
 * a report's figure text.
 */

/** Canvas units per printed CSS pixel. */
export const canvasScale = 1.25;
/** Excalidraw's Liberation Sans (metrics like Arial): plain, like a figure in a report. */
export const canvasFont = 9;
/**
 * The size text starts at on the canvas. A starter diagram's text is
 * Arial-like, wider than the Times New Roman its layout measures, so it goes
 * a bit smaller than the layout's to fit the same room.
 */
export const canvasFontSize = 14;

/** How a starter diagram's shapes start: thin black lines, no sketchiness, like a diagram drawn for a report. */
export const starterStyle = {
  strokeColor: "#000000",
  backgroundColor: "transparent",
  fillStyle: "solid",
  strokeWidth: 1,
  roughness: 0,
  roundness: null,
} as const;

/**
 * The printed size of a drawing `width` × `height` on the canvas: shrunk by
 * canvasScale, then to the text width and a figure's height if still bigger.
 */
export function canvasPrintSize(width: number, height: number) {
  const scale = Math.min(1 / canvasScale, diagramWidth / width, maxDiagramHeight / height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * The figure's drawing from the canvas, if it has one that counts: a drawing
 * belongs to the diagram it started from, so without that diagram (a figure
 * turned back into a picture, or a draft file put together by hand) it isn't
 * shown, and the figure is a picture again.
 */
export const drawingOf = (block: Pick<FigureBlock, "diagram" | "canvas">) => (block.diagram ? block.canvas : undefined);

/**
 * Whether the figure is a diagram that shows in the pages: a use case
 * diagram always (drawn from its lists if not on the canvas), the others
 * (data flow, class, ER) once they're drawn on the canvas.
 */
export const figureDrawn = (block: Pick<FigureBlock, "diagram" | "canvas">) =>
  block.diagram?.kind === "useCase" || drawingOf(block) !== undefined;

/**
 * An SVG as an image URL. The pages show a drawing through an <img>, never
 * as markup: a draft file is any JSON someone sends, and an image can't run
 * script.
 */
export const svgDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
