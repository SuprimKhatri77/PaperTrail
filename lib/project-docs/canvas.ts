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
 * (data flow, class, ER and the other UML diagrams) once they're drawn on the canvas.
 */
export const figureDrawn = (block: Pick<FigureBlock, "diagram" | "canvas">) =>
  block.diagram?.kind === "useCase" || drawingOf(block) !== undefined;

/**
 * An SVG as an image URL. The pages show a drawing through an <img>, never
 * as markup: a draft file is any JSON someone sends, and an image can't run
 * script.
 */
export const svgDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** What the canvas's own rules (restacked, followed) need of an element. */
export type CanvasShape = {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isDeleted: boolean;
  groupIds: readonly string[];
  containerId?: string | null;
  customData?: Record<string, unknown>;
  /** A line's or arrow's points, relative to x and y, and the shapes its ends are fastened to. */
  points?: readonly (readonly [number, number])[];
  startBinding?: { elementId: string } | null;
  endBinding?: { elementId: string } | null;
  elbowed?: boolean;
  version: number;
  versionNonce: number;
  updated: number;
};

/** `element` changed, as the canvas must be told: a new version. */
export const bumped = <T extends CanvasShape>(element: T, change: Partial<CanvasShape>): T => ({
  ...element,
  ...change,
  version: element.version + 1,
  versionNonce: Math.floor(Math.random() * 2 ** 31),
  updated: Date.now(),
});

/**
 * Text that sits by one end of a line, like an ER diagram's 1 and N: the
 * line is marked `{ line: name }` and the text `{ byLine: { line: name, end,
 * at } }`, `at` being where that end was when the text was put there. Names,
 * not ids, as the canvas gives the starter's shapes new ids.
 */
export type ByLine = { line: string; end: "start" | "end"; at: [number, number] };

const byLineOf = (element: CanvasShape) => {
  const by = element.customData?.byLine as ByLine | undefined;
  return by && typeof by.line === "string" && Array.isArray(by.at) ? by : undefined;
};

/**
 * The canvas's shapes with each text that sits by a line's end moved as far
 * as that end moved (an entity dragged, so its lines with it), or null when
 * none did. Text moved by hand stays where it was put; text whose line is
 * gone, or copied with it so two lines share the name, stays put.
 */
export function followed<T extends CanvasShape>(elements: readonly T[]): T[] | null {
  const lines = new Map<string, T | null>();
  for (const element of elements) {
    const name = element.customData?.line;
    if (element.isDeleted || typeof name !== "string" || !element.points?.length) continue;
    lines.set(name, lines.has(name) ? null : element);
  }
  let changed = false;
  const result = elements.map((element) => {
    const by = element.isDeleted ? undefined : byLineOf(element);
    const line = by && lines.get(by.line);
    if (!by || !line) return element;
    const [px, py] = line.points![by.end === "start" ? 0 : line.points!.length - 1];
    const now: [number, number] = [line.x + px, line.y + py];
    const [dx, dy] = [now[0] - by.at[0], now[1] - by.at[1]];
    // Under a pixel is the canvas fastening the line to its shapes (it moves its ends by half a pixel), not a move.
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return element;
    changed = true;
    return bumped(element, {
      x: element.x + dx,
      y: element.y + dy,
      customData: { ...element.customData, byLine: { ...by, at: now } },
    });
  });
  return changed ? result : null;
}
