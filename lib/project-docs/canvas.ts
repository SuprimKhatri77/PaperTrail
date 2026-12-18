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

/** A node's place on a grid: its column and row. */
export type Cell = { column: number; row: number };

/**
 * Places `count` boxes on a grid `columns` wide so that the ones joined by
 * `edges` sit near each other, for a diagram the agent wrote: the most joined
 * goes in the middle, then each next (the one most joined to those placed)
 * in the free cell nearest the ones it's joined to. Lines between neighbours
 * don't cross another box; between boxes further apart, they may.
 */
export function placeOnGrid(count: number, edges: readonly (readonly [number, number])[], columns: number): Cell[] {
  const width = Math.max(1, Math.min(columns, count));
  const rows = Math.ceil(count / width);
  const joined = (a: number, b: number) =>
    edges.filter(([from, to]) => (from === a && to === b) || (from === b && to === a)).length;
  const degree = (node: number) => edges.filter(([from, to]) => from === node || to === node).length;
  const cells: (Cell | undefined)[] = Array.from({ length: count }, () => undefined);
  const taken = new Set<string>();
  const free = () =>
    Array.from({ length: rows * width }, (_, index) => ({
      column: index % width,
      row: Math.floor(index / width),
    })).filter((cell) => !taken.has(`${cell.column},${cell.row}`));
  // Up to six, every placing is tried (some thousands at most); more, the best found by moving one at a time.
  if (count <= 6) return bestPlacing(count, edges, width, rows);
  const middle = { column: (width - 1) / 2, row: (rows - 1) / 2 };
  const distance = (a: Cell, b: Cell) => Math.hypot(a.column - b.column, a.row - b.row);
  for (let placed = 0; placed < count; placed++) {
    const waiting = cells.flatMap((cell, node) => (cell ? [] : [node]));
    const pull = (node: number) => cells.reduce((sum, cell, other) => sum + (cell ? joined(node, other) : 0), 0);
    // The one most joined to those placed, then the most joined of all, then the first.
    const node = waiting.reduce((best, each) =>
      pull(each) > pull(best) || (pull(each) === pull(best) && degree(each) > degree(best)) ? each : best,
    );
    const neighbours = cells.flatMap((cell, other) => (cell && joined(node, other) ? [cell] : []));
    const cost = (cell: Cell) =>
      neighbours.length > 0 ? neighbours.reduce((sum, each) => sum + distance(cell, each), 0) : distance(cell, middle);
    const cell = free().reduce((best, each) => (cost(each) < cost(best) - 1e-9 ? each : best));
    cells[node] = cell;
    taken.add(`${cell.column},${cell.row}`);
  }
  return improved(cells as Cell[], edges, width, rows);
}

/** How far point `p` is from the segment `a`–`b`. */
function fromSegment(p: Cell, a: Cell, b: Cell) {
  const [dx, dy] = [b.column - a.column, b.row - a.row];
  const t = Math.max(0, Math.min(1, ((p.column - a.column) * dx + (p.row - a.row) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.column - (a.column + t * dx), p.row - (a.row + t * dy));
}

/** Whether segments `a`–`b` and `c`–`d` cross (not just touch). */
function cross(a: Cell, b: Cell, c: Cell, d: Cell) {
  const side = (p: Cell, q: Cell, r: Cell) =>
    Math.sign((q.column - p.column) * (r.row - p.row) - (q.row - p.row) * (r.column - p.column));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/**
 * How bad a placing is: the lines' lengths, more for a line that runs through
 * another box (it would hide behind it), and some for two lines that cross.
 */
function placingCost(cells: Cell[], edges: readonly (readonly [number, number])[]) {
  let cost = 0;
  edges.forEach(([from, to], index) => {
    const [a, b] = [cells[from], cells[to]];
    cost += Math.hypot(a.column - b.column, a.row - b.row);
    cells.forEach((cell, node) => {
      if (node !== from && node !== to && fromSegment(cell, a, b) < 0.3) cost += 4;
    });
    for (const [other, there] of edges.slice(index + 1)) {
      if ([other, there].includes(from) || [other, there].includes(to)) continue;
      if (cross(a, b, cells[other], cells[there])) cost += 1;
    }
  });
  return cost;
}

/** The placing that costs least, of all of them; the first found of those that cost the same. */
function bestPlacing(count: number, edges: readonly (readonly [number, number])[], width: number, rows: number) {
  const all = Array.from({ length: rows * width }, (_, index) => ({
    column: index % width,
    row: Math.floor(index / width),
  }));
  let best: Cell[] = all.slice(0, count);
  let bestCost = Infinity;
  const used = new Set<number>();
  const cells: Cell[] = [];
  const place = (node: number) => {
    if (node === count) {
      const cost = placingCost(cells, edges);
      if (cost < bestCost - 1e-9) [best, bestCost] = [[...cells], cost];
      return;
    }
    for (const [index, cell] of all.entries()) {
      if (used.has(index)) continue;
      used.add(index);
      cells.push(cell);
      place(node + 1);
      cells.pop();
      used.delete(index);
    }
  };
  place(0);
  return best;
}

/** The placing made better a box at a time: each tried in every other cell (swapping with a box there) while that helps. */
function improved(start: Cell[], edges: readonly (readonly [number, number])[], width: number, rows: number) {
  let cells = start;
  let cost = placingCost(cells, edges);
  const all = Array.from({ length: rows * width }, (_, index) => ({
    column: index % width,
    row: Math.floor(index / width),
  }));
  for (let round = 0; round < 20; round++) {
    let better = false;
    for (let node = 0; node < cells.length; node++) {
      for (const cell of all) {
        const there = cells.findIndex((each) => each.column === cell.column && each.row === cell.row);
        if (there === node) continue;
        const next = cells.map((each, index) => (index === node ? cell : index === there ? cells[node] : each));
        const nextCost = placingCost(next, edges);
        if (nextCost < cost - 1e-9) [cells, cost, better] = [next, nextCost, true];
      }
    }
    if (!better) break;
  }
  return cells;
}
