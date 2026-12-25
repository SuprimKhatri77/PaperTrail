import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";

import type { ClassModel } from "./agent-diagrams";
import { type ByLine, bumped, canvasFont, canvasFontSize, type CanvasShape, placeOnGrid, starterStyle } from "./canvas";
import type { DiagramActor } from "./use-case";

/*
 * The UML class diagram a student starts from on the canvas (components/
 * project-docs/diagram-canvas.tsx): a class is a box in three parts, its
 * name, its attributes and its methods. What the document already says fills
 * them: a class for each actor its use case diagrams name, with that actor's
 * use cases as its methods. The student adds the rest (the things the system
 * keeps, and the lines between them) on the canvas.
 *
 * Each class's parts are grouped, to move as one, and stacked: a part that
 * grows with its text pushes the ones under it down (restacked, run by the
 * canvas). Only the type comes from Excalidraw here: the browser turns these
 * into elements with its convertToExcalidrawElements.
 */

/** Most classes the starter places: two rows of three. */
export const maxClasses = 6;
/** Most methods a class starts with; more use cases than that are left for the student to add. */
export const maxClassMethods = 10;
/** Boxes when the document names no one yet. */
const defaultActors: DiagramActor[] = [
  { name: "User", cases: [] },
  { name: "Admin", cases: [] },
];

const COLUMNS = 3;
const GAP = 48;
/** Excalidraw's line height for Liberation Sans, and the room it keeps around text in a shape. */
const LINE = canvasFontSize * 1.15;
const PADDING = 5;
/**
 * About the widest a character of Liberation Sans at canvasFontSize is, on
 * average: a box is made wide enough for its longest line, since text that
 * wraps would grow a part over the one below it. The canvas measures the
 * text itself once open.
 */
const CHARACTER = canvasFontSize * 0.6;
const MIN_WIDTH = 140;

/** The words of a name, for a class or method name: "Borrow a book" → Borrow, a, book. */
const words = (name: string) => name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** "Library member" → "LibraryMember". */
export const className = (name: string) => words(name).map(capital).join("") || "Class";

/** "Borrow a book" → "borrowABook", "PDF report" → "pdfReport". */
export function methodName(name: string) {
  const [first = "operation", ...rest] = words(name);
  return first.toLowerCase() + rest.map(capital).join("");
}

/** The actors to draw: the named ones, else User and Admin; at most maxClasses. */
function placed(actors: DiagramActor[]) {
  const named = actors.map((actor) => ({ ...actor, name: actor.name.trim() })).filter((actor) => actor.name);
  return (named.length > 0 ? named : defaultActors).slice(0, maxClasses);
}

/** A box in parts: its title, centred, then each part's lines from the left. */
type Box = { id: string; title: string; parts: string[][] };

const partHeight = (lines: number) => Math.ceil(lines * LINE + PADDING * 2 + 8);
const titleHeight = partHeight(1);
const boxWidth = (box: Box) =>
  Math.max(
    MIN_WIDTH,
    Math.ceil(Math.max(box.title.length, ...box.parts.flat().map((line) => line.length)) * CHARACTER) +
      PADDING * 2 +
      16,
  );
const boxHeight = (box: Box) => titleHeight + box.parts.reduce((sum, part) => sum + partHeight(part.length), 0);

/** A box's shapes at `x`, `y`, `width` wide: its parts stacked and grouped, the title first. */
function boxShapes(box: Box, x: number, top: number, width: number): ExcalidrawElementSkeleton[] {
  const shapes: ExcalidrawElementSkeleton[] = [];
  const groupIds = [`${box.id}-group`];
  let y = top;
  let parts = 0;
  const part = (id: string, height: number, text: string, title: boolean) => {
    shapes.push({
      ...starterStyle,
      type: "rectangle",
      id,
      groupIds,
      customData: { stackPart: parts++ },
      x,
      y,
      width,
      height,
      backgroundColor: "#ffffff",
      // An empty part (a class with no methods yet) is a plain box.
      ...(text
        ? {
            label: {
              text,
              fontSize: canvasFontSize,
              fontFamily: canvasFont,
              strokeColor: starterStyle.strokeColor,
              ...(title ? {} : { textAlign: "left", verticalAlign: "top" }),
            },
          }
        : {}),
    });
    y += height;
  };
  part(box.id, titleHeight, box.title, true);
  box.parts.forEach((lines, number) =>
    part(`${box.id}-part-${number}`, partHeight(lines.length), lines.join("\n"), false),
  );
  return shapes;
}

/** One class box at the origin, as wide as its text: for the canvas's shape library (canvas-library.ts). */
export const classBox = (title: string, parts: string[][]) => {
  const box = { id: "class", title, parts };
  return boxShapes(box, 0, 0, boxWidth(box));
};

/** The boxes in rows of three, each column as wide as its widest box, each row as tall as its tallest. */
function laidOut(boxes: Box[]): ExcalidrawElementSkeleton[] {
  const columns = Array.from({ length: Math.min(COLUMNS, boxes.length) }, (_, column) =>
    Math.max(...boxes.filter((_, index) => index % COLUMNS === column).map(boxWidth)),
  );
  const rows = Array.from({ length: Math.ceil(boxes.length / COLUMNS) }, (_, row) =>
    Math.max(...boxes.slice(row * COLUMNS, row * COLUMNS + COLUMNS).map(boxHeight)),
  );
  return boxes.flatMap((box, index) => {
    const column = index % COLUMNS;
    const row = Math.floor(index / COLUMNS);
    const x = columns.slice(0, column).reduce((sum, width) => sum + width + GAP, 0);
    const y = rows.slice(0, row).reduce((sum, height) => sum + height + GAP, 0);
    return boxShapes(box, x, y, columns[column]);
  });
}

/**
 * A UML class diagram to start from: a class for each actor (`Member`), with
 * an id and a name to start its attributes, and its use cases as methods
 * (`+ borrowBook()`).
 */
export function canvasOfClasses(actors: DiagramActor[]): ExcalidrawElementSkeleton[] {
  return laidOut(
    placed(actors).map((actor, index) => {
      const methods = [...new Set(actor.cases.map(methodName))].slice(0, maxClassMethods);
      return {
        id: `class-${index}`,
        title: className(actor.name),
        parts: [
          ["- id: int", "- name: String"],
          (methods.length > 0 ? methods : ["operation"]).map((method) => `+ ${method}()`),
        ],
      };
    }),
  );
}

/* A class diagram the student's agent wrote (agent-diagrams.ts), laid out. */

/** Room between boxes on the grid, for the lines' names and multiplicities. */
const GRID_GAP = { across: 130, down: 110 };
const NOTE_SIZE = 12;

type Point = { x: number; y: number };
const round = (value: number) => Math.round(value * 10) / 10;

/** Where the line from a box's middle toward `to` leaves the box. */
function edgeOf(box: { x: number; y: number; width: number; height: number }, to: Point): Point {
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const [dx, dy] = [to.x - middle.x, to.y - middle.y];
  const scale = Math.min(box.width / 2 / Math.abs(dx || 1e-9), box.height / 2 / Math.abs(dy || 1e-9));
  return { x: middle.x + dx * scale, y: middle.y + dy * scale };
}

/**
 * A UML class diagram from the agent's classes and relationships: the
 * classes on a grid, those related next to each other, each column as wide as
 * its widest and each row as tall as its tallest; a line between related
 * classes, fastened to the parts it leaves from, with the association's name
 * on it and its multiplicities by its ends; inheritance an arrow with a
 * hollow triangle to the parent, aggregation and composition a hollow or
 * filled diamond at the whole.
 */
export function canvasOfClassModel(model: ClassModel): ExcalidrawElementSkeleton[] {
  const boxes: Box[] = model.classes.map((each, index) => ({
    id: `class-${index}`,
    title: each.name,
    parts: [each.attributes, each.methods],
  }));
  const index = new Map(model.classes.map((each, place) => [each.name, place]));
  const relations = model.relations.filter((each) => index.has(each.from) && index.has(each.to));
  const width = boxes.length <= 4 ? 2 : 3;
  const cells = placeOnGrid(
    boxes.length,
    relations.map((each) => [index.get(each.from)!, index.get(each.to)!] as const),
    width,
  );
  const columns = Array.from({ length: Math.max(...cells.map((cell) => cell.column)) + 1 }, (_, column) =>
    Math.max(MIN_WIDTH, ...boxes.filter((_, place) => cells[place].column === column).map(boxWidth)),
  );
  const rows = Array.from({ length: Math.max(...cells.map((cell) => cell.row)) + 1 }, (_, row) =>
    Math.max(0, ...boxes.filter((_, place) => cells[place].row === row).map(boxHeight)),
  );
  // Each box at the middle of its column, the top of its row.
  const placed = boxes.map((box, place) => {
    const { column, row } = cells[place];
    const left = columns.slice(0, column).reduce((sum, each) => sum + each + GRID_GAP.across, 0);
    const own = boxWidth(box);
    return {
      box,
      x: round(left + (columns[column] - Math.max(MIN_WIDTH, own)) / 2),
      y: rows.slice(0, row).reduce((sum, each) => sum + each + GRID_GAP.down, 0),
      width: Math.max(MIN_WIDTH, own),
      height: boxHeight(box),
    };
  });
  const shapes = placed.flatMap((each) => boxShapes(each.box, each.x, each.y, each.width));

  /** The part of a box a point on its outline is on, to fasten a line's end to. */
  const partAt = (place: number, point: Point) => {
    const { box, y } = placed[place];
    let top = y + titleHeight;
    if (point.y <= top) return box.id;
    for (const [number, lines] of box.parts.entries()) {
      top += partHeight(lines.length);
      if (point.y <= top + 0.5) return `${box.id}-part-${number}`;
    }
    return `${box.id}-part-${box.parts.length - 1}`;
  };
  const middleOf = (place: number) => ({
    x: placed[place].x + placed[place].width / 2,
    y: placed[place].y + placed[place].height / 2,
  });

  relations.forEach((relation, number) => {
    const [a, b] = [index.get(relation.from)!, index.get(relation.to)!];
    const start = edgeOf(placed[a], middleOf(b));
    const end = edgeOf(placed[b], middleOf(a));
    const name = `relation-${number}`;
    const heads =
      relation.kind === "inheritance"
        ? { startArrowhead: null, endArrowhead: "triangle_outline" as const }
        : relation.kind === "aggregation"
          ? { startArrowhead: "diamond_outline" as const, endArrowhead: null }
          : relation.kind === "composition"
            ? { startArrowhead: "diamond" as const, endArrowhead: null }
            : { startArrowhead: null, endArrowhead: null };
    shapes.push({
      ...starterStyle,
      customData: { line: name },
      type: "arrow",
      x: round(start.x),
      y: round(start.y),
      points: [
        [0, 0],
        [round(end.x - start.x), round(end.y - start.y)],
      ],
      ...heads,
      start: { id: partAt(a, start) },
      end: { id: partAt(b, end) },
      ...(relation.name
        ? {
            label: {
              text: relation.name,
              fontSize: NOTE_SIZE,
              fontFamily: canvasFont,
              strokeColor: starterStyle.strokeColor,
            },
          }
        : {}),
    });
    // The multiplicities just off the line by each end, following that end.
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    for (const [text, point, at, sign] of [
      [relation.fromMany, start, "start", 1],
      [relation.toMany, end, "end", -1],
    ] as const) {
      if (!text) continue;
      const along = { x: point.x + sign * 14 * Math.cos(angle), y: point.y + sign * 14 * Math.sin(angle) };
      const off = { x: along.x + 12 * Math.sin(angle), y: along.y - 12 * Math.cos(angle) };
      const byLine: ByLine = { line: name, end: at, at: [round(point.x), round(point.y)] };
      shapes.push({
        type: "text",
        id: `${name}-${at}`,
        customData: { byLine },
        x: round(off.x - (text.length * NOTE_SIZE * 0.55) / 2),
        y: round(off.y - NOTE_SIZE * 0.6),
        text,
        fontSize: NOTE_SIZE,
        fontFamily: canvasFont,
        strokeColor: starterStyle.strokeColor,
      });
    }
  });
  return shapes;
}

/**
 * The canvas's shapes with each box's parts stacked again, or null when
 * they are: a part that grew with its text into the one under it pushes that
 * one (and its text, and the parts under it) down. A box's parts are the
 * rectangles of a group marked with their place (`stackPart`); a box copied
 * on the canvas is a new group, so a box of its own. A line fastened to a
 * part pushed down has that end moved down with it; its other points stay.
 */
export function restacked<T extends CanvasShape>(elements: readonly T[]): T[] | null {
  const stacks = new Map<string, T[]>();
  for (const element of elements) {
    const place = element.customData?.stackPart;
    const group = element.groupIds[0];
    if (element.isDeleted || element.type !== "rectangle" || typeof place !== "number" || !group) continue;
    stacks.set(group, [...(stacks.get(group) ?? []), element]);
  }
  const down = new Map<string, number>();
  for (const stack of stacks.values()) {
    const parts = stack
      .map((part) => ({ part, y: part.y }))
      .sort((a, b) => (a.part.customData!.stackPart as number) - (b.part.customData!.stackPart as number));
    for (const [index, below] of parts.entries()) {
      if (index === 0) continue;
      const above = parts[index - 1];
      const bottom = above.y + above.part.height;
      const side = below.part.x < above.part.x + above.part.width && above.part.x < below.part.x + below.part.width;
      // Only a part still under the one above it and overlapping it: one moved aside or above stays where it is.
      if (!side || below.y <= above.y || below.y >= bottom - 0.5) continue;
      down.set(below.part.id, bottom - below.part.y);
      below.y = bottom;
    }
  }
  if (down.size === 0) return null;
  return elements.map((element) => {
    const by = down.get(element.id) ?? (element.containerId ? down.get(element.containerId) : undefined);
    if (by !== undefined) return bumped(element, { y: element.y + by });
    const { points } = element;
    // An elbow arrow keeps its right angles by its own routing, which moving one end here would break: left as it was.
    if (!points || points.length < 2 || element.isDeleted || element.elbowed) return element;
    const start = (element.startBinding && down.get(element.startBinding.elementId)) ?? 0;
    const end = (element.endBinding && down.get(element.endBinding.elementId)) ?? 0;
    if (start === 0 && end === 0) return element;
    // The line starts `start` lower, so its other points go up by as much to stay put, and its last by `end`.
    const last = points.length - 1;
    const moved = points.map(
      ([x, y], index) => [x, index === 0 ? y : y - start + (index === last ? end : 0)] as [number, number],
    );
    const ys = moved.map(([, y]) => y);
    return bumped(element, { y: element.y + start, points: moved, height: Math.max(...ys) - Math.min(...ys) });
  });
}
