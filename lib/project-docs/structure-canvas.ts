import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";

import { canvasFont, canvasFontSize, starterStyle } from "./canvas";
import type { DiagramActor } from "./use-case";

/*
 * The class and ER diagrams a student starts from on the canvas (components/
 * project-docs/diagram-canvas.tsx). Both are boxes in parts: a class is its
 * name, its attributes and its methods (UML); a table is its name and its
 * columns (an ER diagram in crow's foot style, the tables a database design
 * shows). What the document already says fills them: a class or a table for
 * each actor its use case diagrams name, and each actor's use cases as its
 * class's methods. The student adds the rest (the things the system keeps,
 * and the lines between them) on the canvas.
 *
 * Each box's parts are grouped, to move as one, and stacked: a part that
 * grows with its text pushes the ones under it down (restacked, run by the
 * canvas). Only the type comes from Excalidraw here: the browser turns these
 * into elements with its convertToExcalidrawElements.
 */

/** Most classes or tables a starter places: two rows of three. */
export const maxStructureBoxes = 6;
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

/** The actors to draw: the named ones, else User and Admin; each once, at most maxStructureBoxes. */
function placed(actors: DiagramActor[]) {
  const named = actors.map((actor) => ({ ...actor, name: actor.name.trim() })).filter((actor) => actor.name);
  return (named.length > 0 ? named : defaultActors).slice(0, maxStructureBoxes);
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

/** The boxes in rows of three, each column as wide as its widest box, each row as tall as its tallest. */
function laidOut(boxes: Box[]): ExcalidrawElementSkeleton[] {
  const columns = Array.from({ length: Math.min(COLUMNS, boxes.length) }, (_, column) =>
    Math.max(...boxes.filter((_, index) => index % COLUMNS === column).map(boxWidth)),
  );
  const rows = Array.from({ length: Math.ceil(boxes.length / COLUMNS) }, (_, row) =>
    Math.max(...boxes.slice(row * COLUMNS, row * COLUMNS + COLUMNS).map(boxHeight)),
  );
  const shapes: ExcalidrawElementSkeleton[] = [];
  boxes.forEach((box, index) => {
    const column = index % COLUMNS;
    const row = Math.floor(index / COLUMNS);
    const x = columns.slice(0, column).reduce((sum, width) => sum + width + GAP, 0);
    let y = rows.slice(0, row).reduce((sum, height) => sum + height + GAP, 0);
    const width = columns[column];
    const groupIds = [`${box.id}-group`];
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
        label: {
          text,
          fontSize: canvasFontSize,
          fontFamily: canvasFont,
          strokeColor: starterStyle.strokeColor,
          ...(title ? {} : { textAlign: "left", verticalAlign: "top" }),
        },
      });
      y += height;
    };
    part(box.id, titleHeight, box.title, true);
    box.parts.forEach((lines, number) =>
      part(`${box.id}-part-${number}`, partHeight(lines.length), lines.join("\n"), false),
    );
  });
  return shapes;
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

/**
 * An ER diagram to start from, in crow's foot style: a table for each actor,
 * with its key and a name to start its columns.
 */
export function canvasOfTables(actors: DiagramActor[]): ExcalidrawElementSkeleton[] {
  return laidOut(
    placed(actors).map((actor, index) => ({
      id: `table-${index}`,
      title: actor.name,
      parts: [["id (PK)", "name"]],
    })),
  );
}

/** What restacked needs of a canvas element. */
type Shape = {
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
  version: number;
  versionNonce: number;
  updated: number;
};

/**
 * The canvas's shapes with each box's parts stacked again, or null when
 * they are: a part that grew with its text into the one under it pushes that
 * one (and its text, and the parts under it) down. A box's parts are the
 * rectangles of a group marked with their place (`stackPart`); a box copied
 * on the canvas is a new group, so a box of its own. Lines fastened to a
 * part pushed down stay where they were, for the canvas to move them when
 * the part is next moved by hand.
 */
export function restacked<T extends Shape>(elements: readonly T[]): T[] | null {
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
    return by === undefined
      ? element
      : {
          ...element,
          y: element.y + by,
          version: element.version + 1,
          versionNonce: Math.floor(Math.random() * 2 ** 31),
          updated: Date.now(),
        };
  });
}
